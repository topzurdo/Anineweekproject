import type Dockerode from "dockerode";
import { mkdir, mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { env } from "../env";
import { pipelineLog } from "../pipeline-logger";
import { sanitizePgText } from "../sanitize-pg-text";
import type { ApiSmokeTest } from "../schemas/generated-bot-project";
import { demuxDockerLogsBuffer } from "./docker-log-utils";
import { sanitizeRequirementsTxtForPip } from "./sanitize-requirements";
import {
    isBlockedAnonymousSmokeHostOrUrl,
} from "./smoke-test-filter";

export interface ProjectFile {
  path: string;
  content: string;
}

type DockerClient = InstanceType<typeof Dockerode>;

/** Docker Engine при createContainer не делает pull — подтягиваем образ при отсутствии локально. */
async function ensureDockerImagePulled(docker: DockerClient, imageRef: string): Promise<void> {
  try {
    await docker.getImage(imageRef).inspect();
    return;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/no such image|404/i.test(msg)) {
      throw err;
    }
  }

  const stream = await docker.pull(imageRef);
  await new Promise<void>((resolve, reject) => {
    docker.modem.followProgress(stream, (finishErr: Error | null) => {
      if (finishErr) reject(finishErr);
      else resolve();
    });
  });
}

function isHttpsOrHttpUrl(u: string): boolean {
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch {
    return false;
  }
}

function normalizeVerifyEntrypoint(raw: string | undefined): string {
  const d = raw?.trim() || "main.py";
  const parts = d
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .filter((p) => p && p !== "." && p !== "..");
  const joined = parts.join("/");
  if (!joined || !/^[a-zA-Z0-9./_-]+$/.test(joined)) return "main.py";
  return joined;
}

/**
 * pip install + ast.parse + опционально GET по apiSmokeTests (CODEGEN_HTTP_SMOKE).
 * + пробный запуск entrypoint с таймаутом: ловит ImportError/ModuleNotFoundError (раньше только AST — импорты не проверялись).
 */
export async function verifyPythonProjectInDocker(
  files: ProjectFile[],
  options?: { apiSmokeTests?: ApiSmokeTest[]; entrypoint?: string }
): Promise<{ ok: boolean; log: string }> {
  if (env.CODEGEN_SKIP_DOCKER) {
    pipelineLog("verify", "skipped CODEGEN_SKIP_DOCKER", { files: files.length });
    return { ok: true, log: "[verify] пропущено (CODEGEN_SKIP_DOCKER)" };
  }

  const workDir = await mkdtemp(path.join(tmpdir(), "botforge-verify-"));
  const verifyStarted = Date.now();
  try {
    for (const f of files) {
      const rel = f.path.replace(/^[/\\]+/, "");
      const fp = path.join(workDir, rel);
      await mkdir(path.dirname(fp), { recursive: true });
      const content =
        rel.replace(/\\/g, "/").toLowerCase() === "requirements.txt"
          ? sanitizeRequirementsTxtForPip(f.content)
          : f.content;
      await writeFile(fp, content, "utf8");
    }

    const smokeRaw =
      env.CODEGEN_HTTP_SMOKE && options?.apiSmokeTests?.length
        ? options.apiSmokeTests.filter((t) => t?.url && isHttpsOrHttpUrl(t.url)).slice(0, 5)
        : [];
    let skippedAuthSmoke = 0;
    const smokeTests = smokeRaw.filter((t) => {
      if (isBlockedAnonymousSmokeHostOrUrl(t.url)) {
        skippedAuthSmoke += 1;
        return false;
      }
      return true;
    });

    if (skippedAuthSmoke > 0) {
      pipelineLog("verify", "skipped auth-only smoke urls", {
        skipped: skippedAuthSmoke,
      });
    }

    if (smokeTests.length > 0) {
      await writeFile(
        path.join(workDir, ".botforge-api-smoke.json"),
        JSON.stringify(smokeTests),
        "utf8"
      );
    }

    const smokeShell =
      smokeTests.length > 0
        ? `
if [ -f /bot/.botforge-api-smoke.json ]; then
python <<'SMOKE'
import json, sys
from urllib.error import HTTPError, URLError
from urllib import request

path = "/bot/.botforge-api-smoke.json"
try:
    raw = open(path, encoding="utf-8").read()
    tests = json.loads(raw)
except Exception as e:
    print("smoke: bad JSON %s" % (e,), file=sys.stderr)
    sys.exit(1)
if not isinstance(tests, list) or not tests:
    sys.exit(0)
ua = "BotForge-CodegenVerify/1.0"
for i, t in enumerate(tests):
    url = str(t.get("url") or "").strip()
    if not url:
        print("smoke[%d]: missing url" % i, file=sys.stderr)
        sys.exit(1)
    low = url.lower()
    if "generativelanguage.googleapis.com" in low:
        print("smoke[%d]: skipped (anonymous GET would 403): %s" % (i, url), file=sys.stderr)
        continue
    method = (t.get("method") or "GET").upper()
    if method != "GET":
        print("smoke[%d]: only GET supported" % i, file=sys.stderr)
        sys.exit(1)
    exp = int(t.get("expectedStatus") or 200)
    req = request.Request(url, headers={"User-Agent": ua}, method="GET")
    try:
        with request.urlopen(req, timeout=15) as resp:
            st = resp.getcode()
    except HTTPError as e:
        st = e.code
    except URLError as e:
        print("smoke[%d] %s URLError: %s" % (i, url, e), file=sys.stderr)
        sys.exit(1)
    if st != exp:
        print("smoke[%d] %s status %s expected %s" % (i, url, st, exp), file=sys.stderr)
        sys.exit(1)
    print("smoke[%d] OK %s -> %s" % (i, url, st))
SMOKE
fi
`
        : "";

    const entryRel = normalizeVerifyEntrypoint(options?.entrypoint);
    await writeFile(path.join(workDir, ".botforge-verify-entry.txt"), `${entryRel}\n`, "utf8");

    const hostDir = path.resolve(workDir);
    const script = `set -euo pipefail
export PIP_DEFAULT_TIMEOUT=120
pip install --disable-pip-version-check --root-user-action=ignore -q --retries 8 --timeout 120 -r /bot/requirements.txt
python <<'PY'
import ast, pathlib, sys
root = pathlib.Path("/bot")
failed = False
for p in sorted(root.rglob("*.py")):
    try:
        src = p.read_text(encoding="utf-8")
    except UnicodeDecodeError as e:
        print("UnicodeDecodeError %s: %s" % (p, e), file=sys.stderr)
        failed = True
        continue
    try:
        ast.parse(src, filename=str(p))
    except SyntaxError as e:
        print("SyntaxError %s: %s" % (p, e), file=sys.stderr)
        failed = True
sys.exit(1 if failed else 0)
PY
python <<'BOOT'
import os, subprocess, sys
ep = open("/bot/.botforge-verify-entry.txt", encoding="utf-8").read().strip() or "main.py"
ep = ep.replace("\\\\", "/").lstrip("/")
if ".." in ep or not ep:
    print("BOOT: invalid entrypoint", file=sys.stderr)
    sys.exit(1)
path = "/bot/" + ep
if not os.path.isfile(path):
    print("BOOT: file not found: " + path, file=sys.stderr)
    sys.exit(1)
env = {**os.environ, "TELEGRAM_BOT_TOKEN": "0:000000000000000000000000000000000", "PYTHONUNBUFFERED": "1"}
# Маркеры реальных багов в стартовом коде, которые ДОЛЖНЫ ронять verify
# и триггерить fix-итерацию агента.
HARD_FAIL_MARKERS = (
    "ImportError",
    "ModuleNotFoundError",
    "NameError",
    "AttributeError",
    "TypeError",
    "ValueError",
    "SyntaxError",
    "IndentationError",
    "ZeroDivisionError",
    "KeyError",
    "IndexError",
    "RuntimeError",
)
# Ожидаемая «ошибка» при пробном запуске: плейсхолдер-токен отвергается Telegram.
# Это означает, что импорты прошли и polling дошёл до сетевого вызова — код жив.
EXPECTED_TOKEN_REJECTIONS = (
    "TelegramUnauthorizedError",
    "Unauthorized: invalid token",
    "Unauthorized",
)
def has_hard_fail(text: str) -> bool:
    if not text:
        return False
    if any(m in text for m in HARD_FAIL_MARKERS):
        return True
    # Любой Traceback, не связанный с ожидаемым отказом по токену — баг кода.
    if "Traceback (most recent call last)" in text and not any(
        m in text for m in EXPECTED_TOKEN_REJECTIONS
    ):
        return True
    return False
try:
    p = subprocess.run([sys.executable, "-u", path], env=env, capture_output=True, text=True, timeout=14)
    comb = (p.stderr or "") + (p.stdout or "")
except subprocess.TimeoutExpired as e:
    comb = (e.stderr or "") + (e.stdout or "")
    if has_hard_fail(comb):
        print(comb[:8000], file=sys.stderr)
        sys.exit(1)
    print("[verify] entry boot OK (timeout: polling started after imports)")
    sys.exit(0)
if has_hard_fail(comb):
    print(comb[:8000], file=sys.stderr)
    sys.exit(1)
if any(m in comb for m in EXPECTED_TOKEN_REJECTIONS):
    print("[verify] entry boot OK (token placeholder rejected, polling reachable)")
    sys.exit(0)
if p.returncode != 0:
    # Неизвестный ненулевой exit без явных маркеров — печатаем лог и проваливаем,
    # чтобы агент починил код, а не маскируем под «пробный токен».
    print("[verify] entry boot exit=%s\\n%s" % (p.returncode, comb[:2500]), file=sys.stderr)
    sys.exit(1)
sys.exit(0)
BOOT
${smokeShell}`;

    const Dockerode = (await import("dockerode")).default;
    const docker: DockerClient = new Dockerode({ socketPath: env.DOCKER_SOCKET });
    const imageRef = env.GEMINI_VERIFY_PYTHON_IMAGE;
    pipelineLog("verify", "docker run start", {
      files: files.length,
      smokeTests: smokeTests.length,
      image: imageRef,
      workDirChars: hostDir.length,
      entrypoint: normalizeVerifyEntrypoint(options?.entrypoint),
    });
    await ensureDockerImagePulled(docker, imageRef);

    const container = await docker.createContainer({
      Image: imageRef,
      Cmd: ["bash", "-lc", script],
      HostConfig: {
        Binds: [`${hostDir}:/bot:ro`],
      },
    });

    await container.start();
    const wait = await container.wait();
    let buf: Buffer;
    try {
      buf = await container.logs({ stdout: true, stderr: true });
    } finally {
      try {
        await container.remove();
      } catch {
        /* ignore */
      }
    }

    const logText = sanitizePgText(demuxDockerLogsBuffer(buf), 24_000);
    const status = (wait as { StatusCode?: number }).StatusCode ?? -1;
    const ok = status === 0;
    pipelineLog("verify", "docker run finished", {
      ok,
      exitCode: status,
      totalMs: Date.now() - verifyStarted,
      logChars: logText.length,
    });
    return { ok, log: logText || `(exit ${status})` };
  } catch (err) {
    const msg = sanitizePgText(err instanceof Error ? err.message : String(err), 4000);
    pipelineLog("verify", "docker error", {
      totalMs: Date.now() - verifyStarted,
      error: msg.slice(0, 500),
    });
    return { ok: false, log: `[verify] docker error: ${msg}` };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
