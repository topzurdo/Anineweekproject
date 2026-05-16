import { mkdir, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { env } from "../env";
import { sanitizeRequirementsTxtForPip } from "./sanitize-requirements";
import { demuxDockerLogsBuffer } from "./docker-log-utils";
import { pipelineLog } from "../pipeline-logger";
import type Dockerode from "dockerode";

type DockerClient = InstanceType<typeof Dockerode>;

function isBenignDockerNoSuchContainer(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /no such container|\(HTTP code 404\)/i.test(msg);
}

/**
 * Sandbox Orchestrator — контейнеры с кодом сгенерированных ботов (polling в Telegram).
 *
 * Раньше в development возвращалась заглушка без Docker — бот в Telegram не работал.
 * Теперь при доступном Docker поднимается реальный контейнер с bind-mount проекта.
 */

export interface DeployBotRequest {
  botId: string;
  containerImage: string;
  envVars: Record<string, string>;
  webhookSecret: string;
}

export interface DeployBotResult {
  containerId: string;
  webhookUrl: string;
  status: "running" | "failed";
  startedAt: Date;
}

export interface DeployGeneratedBotParams {
  botId: string;
  telegramToken: string;
  files: { path: string; content: string }[];
  entrypoint: string;
  /**
   * Доп. переменные окружения в контейнере (ключи только [A-Za-z0-9_], значение без переводов строк).
   * Секреты сюда — только серверная инъекция, не попадают в код репозитория пользователя.
   */
  runtimeEnv?: Record<string, string>;
}

function sanitizeRuntimeEnv(vars: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(vars)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) continue;
    const val = String(v).replace(/\r|\n|\0/g, "");
    out.push(`${k}=${val}`);
  }
  return out;
}

export interface DeployGeneratedBotResult {
  containerId: string;
  status: "running" | "failed";
  logTail?: string;
}

async function ensureImagePulled(docker: DockerClient, imageRef: string): Promise<void> {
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

/** Путь хоста для Docker bind (Windows: прямые слэши). */
function dockerBindSource(hostDir: string): string {
  return path.resolve(hostDir).split(path.sep).join("/");
}

/**
 * Если SANDBOX_NETWORK задана, но docker network не существует — не падаем (404), а используем bridge.
 */
async function resolveSandboxNetworkMode(docker: DockerClient): Promise<string | undefined> {
  const want = env.SANDBOX_NETWORK?.trim();
  if (!want) return undefined;
  try {
    const networks = await docker.listNetworks();
    if (networks.some((n) => n.Name === want)) {
      return want;
    }
    console.warn(
      `[botforge] Сеть Docker "${want}" не найдена (см. .env SANDBOX_NETWORK). Запускаем контейнер в сети по умолчанию.`
    );
    return undefined;
  } catch (err) {
    console.warn("[botforge] listNetworks не удался, SANDBOX_NETWORK пропускаем:", err);
    return undefined;
  }
}

/**
 * Удалить контейнер по фиксированному имени (на случай рассинхрона с deployment).
 */
export async function removeBotContainerByName(botId: string): Promise<void> {
  if (env.CODEGEN_SKIP_DOCKER) return;
  try {
    const Dockerode = (await import("dockerode")).default;
    const docker = new Dockerode({ socketPath: env.DOCKER_SOCKET });
    const name = `botforge-bot-${botId}`;
    const c = docker.getContainer(name);
    await c.remove({ force: true });
  } catch {
    /* нет контейнера */
  }
}

/**
 * Запуск сгенерированного Python-бота: образ с pip, каталог проекта в /bot:rw, long polling.
 */
export async function deployGeneratedBotContainer(
  params: DeployGeneratedBotParams
): Promise<DeployGeneratedBotResult> {
  const deployStarted = Date.now();
  if (env.CODEGEN_SKIP_DOCKER) {
    pipelineLog("deploy", "skipped CODEGEN_SKIP_DOCKER", { botId: params.botId });
    return {
      containerId: "",
      status: "failed",
      logTail: "CODEGEN_SKIP_DOCKER=true — отключён Docker, контейнер не создаётся.",
    };
  }

  const Dockerode = (await import("dockerode")).default;
  const docker: DockerClient = new Dockerode({ socketPath: env.DOCKER_SOCKET });
  const image = env.BOT_RUN_PYTHON_IMAGE;

  await ensureImagePulled(docker, image);

  const hostDir = path.join(tmpdir(), "botforge-bot-runs", params.botId);
  await rm(hostDir, { recursive: true, force: true });
  await mkdir(hostDir, { recursive: true });

  for (const f of params.files) {
    const rel = f.path.replace(/^[/\\]+/, "");
    const fp = path.join(hostDir, rel);
    await mkdir(path.dirname(fp), { recursive: true });
    const content =
      rel.replace(/\\/g, "/").toLowerCase() === "requirements.txt"
        ? sanitizeRequirementsTxtForPip(f.content)
        : f.content;
    await writeFile(fp, content, "utf8");
  }

  const bind = `${dockerBindSource(hostDir)}:/bot:rw`;
  const containerName = `botforge-bot-${params.botId}`;
  const rawEp = params.entrypoint.replace(/^[/\\]+/, "");
  const ep =
    rawEp
      .split(/[/\\]+/)
      .filter((p) => p && p !== "." && p !== "..")
      .join("/")
      .replace(/[^a-zA-Z0-9./_-]/g, "") || "main.py";

  pipelineLog("deploy", "prepare", {
    botId: params.botId,
    image,
    entrypoint: ep,
    fileCount: params.files.length,
  });

  try {
    const old = docker.getContainer(containerName);
    await old.inspect();
    await old.remove({ force: true });
  } catch {
    /* не было */
  }

  const startScript = `set -euo pipefail
export PIP_DEFAULT_TIMEOUT=120 PYTHONUNBUFFERED=1
echo "[botforge] ставим зависимости (pip)…"
pip install --disable-pip-version-check --root-user-action=ignore -q --retries 8 --timeout 120 -r /bot/requirements.txt || { echo "[botforge] pip install не удался" >&2; exit 1; }
echo "[botforge] зависимости готовы, запускаем ${ep} (Python -u)…"
exec python -u "/bot/${ep}"
`;

  const hostConfig: Record<string, unknown> = {
    Binds: [bind],
    Memory: env.SANDBOX_MAX_MEMORY_MB * 1024 * 1024,
    NanoCpus: Math.max(1e8, Math.round(env.SANDBOX_MAX_CPU * 1e9)),
    RestartPolicy: { Name: "unless-stopped" },
  };

  const networkMode = await resolveSandboxNetworkMode(docker);
  if (networkMode) {
    hostConfig.NetworkMode = networkMode;
  }

  if (env.NODE_ENV === "production" && env.SANDBOX_USE_RUNSC) {
    hostConfig.Runtime = "runsc";
    hostConfig.ReadonlyRootfs = false;
    hostConfig.SecurityOpt = ["no-new-privileges:true"];
    hostConfig.CapDrop = ["ALL"];
    hostConfig.Tmpfs = { "/tmp": "rw,noexec,nosuid,size=128m" };
  }

  let container: import("dockerode").Container;
  try {
    container = await docker.createContainer({
      name: containerName,
      Image: image,
      Env: [
        `TELEGRAM_BOT_TOKEN=${params.telegramToken}`,
        "PYTHONUNBUFFERED=1",
        ...(params.runtimeEnv ? sanitizeRuntimeEnv(params.runtimeEnv) : []),
      ],
      Cmd: ["bash", "-lc", startScript],
      HostConfig: hostConfig as import("dockerode").HostConfig,
      Labels: { "botforge.botId": params.botId, "botforge.managed": "true" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    pipelineLog("deploy", "createContainer failed", {
      botId: params.botId,
      ms: Date.now() - deployStarted,
    });
    return { containerId: "", status: "failed", logTail: msg.slice(0, 4000) };
  }

  await container.start();

  await new Promise((r) => setTimeout(r, 2000));
  const inspect = await container.inspect();
  if (!inspect.State.Running) {
    let logTail = `Контейнер завершился (exit ${inspect.State.ExitCode ?? "?"})\n`;
    try {
      const buf = await container.logs({ stdout: true, stderr: true, tail: 120 });
      logTail += demuxDockerLogsBuffer(buf as Buffer);
    } catch {
      /* */
    }
    try {
      await container.remove({ force: true });
    } catch {
      /* */
    }
    pipelineLog("deploy", "container exited early", {
      botId: params.botId,
      ms: Date.now() - deployStarted,
      exitCode: inspect.State.ExitCode,
    });
    return { containerId: "", status: "failed", logTail: logTail.slice(0, 8000) };
  }

  pipelineLog("deploy", "running", {
    botId: params.botId,
    ms: Date.now() - deployStarted,
    containerIdLen: inspect.Id.length,
  });
  return { containerId: inspect.Id, status: "running" };
}

/**
 * @deprecated Используйте deployGeneratedBotContainer. Оставлено для совместимости.
 */
export function buildContainerCreateOptions(req: DeployBotRequest) {
  return {
    name: `botforge-bot-${req.botId}`,
    Image: req.containerImage,
    Env: Object.entries(req.envVars).map(([k, v]) => `${k}=${v}`),
    HostConfig: {
      Memory: env.SANDBOX_MAX_MEMORY_MB * 1024 * 1024,
      NanoCpus: Math.round(env.SANDBOX_MAX_CPU * 1e9),
      PidsLimit: 64,
      ReadonlyRootfs: true,
      SecurityOpt: ["no-new-privileges:true"],
      CapDrop: ["ALL"],
      NetworkMode: env.SANDBOX_NETWORK?.trim() || undefined,
      RestartPolicy: { Name: "on-failure", MaximumRetryCount: 3 },
      LogConfig: {
        Type: "json-file",
        Config: { "max-size": "10m", "max-file": "3" },
      },
    },
    Labels: {
      "botforge.botId": req.botId,
      "botforge.managed": "true",
    },
  };
}

export async function deployBot(req: DeployBotRequest): Promise<DeployBotResult> {
  console.warn("[sandbox] deployBot is deprecated; use deployGeneratedBotContainer");
  return {
    containerId: "",
    webhookUrl: `${env.WEBHOOK_BASE_URL}/bot/${req.botId}/webhook`,
    status: "failed",
    startedAt: new Date(),
  };
}

export async function stopBot(containerId: string): Promise<void> {
  if (!containerId || containerId.startsWith("stub-")) return;
  try {
    const Dockerode = (await import("dockerode")).default;
    const docker = new Dockerode({ socketPath: env.DOCKER_SOCKET });
    const container = docker.getContainer(containerId);
    await container.stop({ t: 8 });
  } catch (err) {
    if (!isBenignDockerNoSuchContainer(err)) console.warn("[sandbox] stop failed:", err);
  }
}

export async function removeBot(containerId: string): Promise<void> {
  if (!containerId || containerId.startsWith("stub-")) return;
  try {
    const Dockerode = (await import("dockerode")).default;
    const docker = new Dockerode({ socketPath: env.DOCKER_SOCKET });
    const container = docker.getContainer(containerId);
    await container.remove({ force: true });
  } catch (err) {
    if (!isBenignDockerNoSuchContainer(err)) console.warn("[sandbox] remove failed:", err);
  }
}

export async function tailLogs(containerId: string, lines = 400): Promise<string> {
  if (!containerId || containerId.startsWith("stub-")) {
    return "Контейнер ещё не создан или использовалась старая заглушка. Запустите бота снова.";
  }
  try {
    const Dockerode = (await import("dockerode")).default;
    const docker = new Dockerode({ socketPath: env.DOCKER_SOCKET });
    const container = docker.getContainer(containerId);
    const buf = (await container.logs({
      stdout: true,
      stderr: true,
      tail: lines,
      timestamps: false,
      follow: false,
    })) as Buffer;
    const text = demuxDockerLogsBuffer(buf);
    if (!text.trim()) {
      return "В хвосте логов пока пусто (бот только что запустился или не пишет в stdout/stderr). Подождите и нажмите снова.";
    }
    return text;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
