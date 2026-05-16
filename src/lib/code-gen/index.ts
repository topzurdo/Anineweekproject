import type { BotSpec, Handler, Scene } from "../schemas/bot-spec";

/**
 * Детерминированный генератор Python-кода бота (aiogram 3) из BotSpec.
 *
 * Legacy / шаблоны: основной продуктовый поток теперь — агентная генерация файлов
 * (`runBotCodegenAgent`). Эта функция остаётся для путей «шаблон из каталога» и
 * для обратной совместимости, когда нужно собрать проект из уже известного BotSpec.
 */

export interface GeneratedFile {
  path: string;
  content: string;
}

export interface GeneratedProject {
  files: GeneratedFile[];
  envVars: string[];
}

export function generateBotProject(spec: BotSpec, _botId: string): GeneratedProject {
  const files: GeneratedFile[] = [];

  files.push({ path: "requirements.txt", content: renderRequirementsTxt(spec) });
  files.push({ path: ".gitignore", content: renderGitignore() });
  files.push({ path: ".env.example", content: renderEnvExample(spec) });
  files.push({ path: "README.md", content: renderReadme(spec) });
  files.push({ path: "Dockerfile", content: renderDockerfile() });

  files.push({ path: "main.py", content: renderMainPy(spec) });
  files.push({ path: "scenes.py", content: renderScenesPy(spec) });
  files.push({ path: "storage.py", content: renderStoragePy(spec) });

  for (const integration of spec.integrations) {
    if (integration.kind === "yookassa") {
      files.push({ path: "integrations/yookassa.py", content: renderYookassaPy() });
    } else if (integration.kind === "google_sheets") {
      files.push({ path: "integrations/sheets.py", content: renderSheetsPy() });
    } else if (integration.kind === "openai_chat") {
      files.push({ path: "integrations/openai.py", content: renderOpenAiPy() });
    } else if (integration.kind === "http_webhook") {
      files.push({ path: "integrations/webhook.py", content: renderWebhookPy() });
    }
  }

  files.push({ path: "integrations/__init__.py", content: "" });

  return {
    files,
    envVars: spec.envVars.map((v) => v.name),
  };
}

// ============================================================================
// Python literals (embed JSON for json.loads in generated code)
// ============================================================================

function pyJsonLoadsExpr(value: unknown): string {
  return `json.loads(${JSON.stringify(JSON.stringify(value))})`;
}

// ============================================================================
// Project files
// ============================================================================

function renderRequirementsTxt(spec: BotSpec): string {
  const lines = [
    "aiogram>=3.7.0,<4",
    "python-dotenv>=1.0.0",
    "httpx>=0.27.0",
    "",
  ];
  if (spec.storage.kind === "sqlite") {
    lines.push("aiosqlite>=0.20.0", "");
  }
  for (const integration of spec.integrations) {
    if (integration.kind === "google_sheets") {
      lines.push("google-api-python-client>=2.150.0", "google-auth>=2.35.0", "");
    } else if (integration.kind === "openai_chat") {
      lines.push("openai>=1.50.0", "");
    }
  }
  return lines.filter((l, i, a) => !(l === "" && a[i + 1] === "")).join("\n").trimEnd() + "\n";
}

function renderGitignore(): string {
  return [
    "__pycache__/",
    "*.py[cod]",
    ".venv/",
    "venv/",
    ".env",
    "*.log",
    "data.db",
    "",
  ].join("\n");
}

function renderEnvExample(spec: BotSpec): string {
  const lines = ["TELEGRAM_BOT_TOKEN=", ""];
  for (const v of spec.envVars) {
    lines.push(`# ${v.description}`);
    lines.push(`${v.name}=`);
    lines.push("");
  }
  return lines.join("\n");
}

function renderReadme(spec: BotSpec): string {
  return `# ${spec.name}

${spec.description}

Сгенерировано BotForge — https://botforge.ru

## Запуск

\`\`\`bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# заполни TELEGRAM_BOT_TOKEN и другие переменные
python main.py
\`\`\`

## Категория

${spec.category}

## Сцены

${spec.scenes.map((s) => `- \`${s.id}\` — ${s.name}`).join("\n")}
`;
}

function renderDockerfile(): string {
  return `FROM python:3.12-slim
WORKDIR /app
RUN useradd -r -u 1001 botuser
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER botuser
ENV PYTHONUNBUFFERED=1
CMD ["python", "main.py"]
`;
}

function renderMainPy(spec: BotSpec): string {
  return `"""Точка входа: long polling (aiogram 3)."""
import asyncio
import logging
import os
import sys

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from dotenv import load_dotenv

from scenes import register_handlers
from storage import Storage

load_dotenv()

async def main() -> None:
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token:
        print("TELEGRAM_BOT_TOKEN is required", file=sys.stderr)
        sys.exit(1)

    logging.basicConfig(level=logging.INFO)
    bot = Bot(token, default=DefaultBotProperties(parse_mode=None))
    dp = Dispatcher()
    storage = Storage()
    register_handlers(dp, storage, ${JSON.stringify(spec.defaultScene)})
    logging.info("[bot] starting polling...")
    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
`;
}

function renderStoragePy(spec: BotSpec): string {
  if (spec.storage.kind === "memory") {
    return `"""Персистентное хранилище сессии пользователя (in-memory)."""
from collections import defaultdict


class Storage:
    def __init__(self) -> None:
        self._data: dict[int, dict[str, str]] = defaultdict(dict)

    async def get(self, user_id: int, key: str) -> str | None:
        return self._data[user_id].get(key)

    async def set(self, user_id: int, key: str, value: str) -> None:
        self._data[user_id][key] = value

    async def get_all(self, user_id: int) -> dict[str, str]:
        return dict(self._data[user_id])
`;
  }

  return `"""SQLite-хранилище значений по пользователю."""
import aiosqlite


class Storage:
    def __init__(self, path: str = "data.db") -> None:
        self._path = path
        self._db: aiosqlite.Connection | None = None

    async def _conn(self) -> aiosqlite.Connection:
        if self._db is None:
            self._db = await aiosqlite.connect(self._path)
            await self._db.execute(
                """CREATE TABLE IF NOT EXISTS user_storage (
                    user_id INTEGER NOT NULL,
                    key TEXT NOT NULL,
                    value TEXT NOT NULL,
                    PRIMARY KEY (user_id, key)
                )"""
            )
            await self._db.commit()
        return self._db

    async def get(self, user_id: int, key: str) -> str | None:
        db = await self._conn()
        async with db.execute(
            "SELECT value FROM user_storage WHERE user_id = ? AND key = ?",
            (user_id, key),
        ) as cur:
            row = await cur.fetchone()
        return row[0] if row else None

    async def set(self, user_id: int, key: str, value: str) -> None:
        db = await self._conn()
        await db.execute(
            """INSERT INTO user_storage (user_id, key, value) VALUES (?, ?, ?)
               ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value""",
            (user_id, key, value),
        )
        await db.commit()

    async def get_all(self, user_id: int) -> dict[str, str]:
        db = await self._conn()
        async with db.execute(
            "SELECT key, value FROM user_storage WHERE user_id = ?",
            (user_id,),
        ) as cur:
            rows = await cur.fetchall()
        return {k: v for k, v in rows}
`;
}

function triggerPriority(triggerType: Handler["trigger"]["type"]): number {
  const order: Partial<Record<Handler["trigger"]["type"], number>> = {
    command: 0,
    callback_query: 1,
    text_exact: 2,
    text_contains: 3,
    photo: 4,
    contact: 5,
    location: 6,
    any_text: 100,
  };
  return order[triggerType] ?? 50;
}

function buildRunActionBranches(spec: BotSpec): string {
  const parts: string[] = [];
  if (spec.integrations.some((i) => i.kind === "google_sheets")) {
    parts.push(`        elif t == "sheets_append":
            try:
                cols = [session["storage"].get(c, "") for c in action["columns"]]
                await append_row(action["spreadsheetId"], action["sheetName"], cols)
            except Exception as e:
                logger.exception("sheets_append failed: %s", e)`);
  }
  if (spec.integrations.some((i) => i.kind === "yookassa")) {
    parts.push(`        elif t == "yookassa_payment":
            try:
                url = await create_payment(float(action["amountRub"]), action["description"])
                await message.answer("Оплатите по ссылке: " + url)
            except Exception as e:
                logger.exception("yookassa_payment failed: %s", e)
                await message.answer("Не удалось создать платёж, попробуйте позже.")`);
  }
  if (spec.integrations.some((i) => i.kind === "openai_chat")) {
    parts.push(`        elif t == "ai_answer":
            try:
                user_text = message.text or ""
                reply = await ask_ai(
                    action["systemPrompt"],
                    user_text,
                    float(action.get("temperature") or 0.7),
                )
                await message.answer(reply)
            except Exception as e:
                logger.exception("ai_answer failed: %s", e)
                await message.answer("Не получилось ответить. Попробуйте ещё раз.")`);
  }
  return parts.length ? "\n" + parts.join("\n") : "";
}

function renderScenesPy(spec: BotSpec): string {
  const sceneEntries = spec.scenes
    .filter((s) => s.entryActions && s.entryActions.length > 0)
    .map((s) => `    ${JSON.stringify(s.id)}: ${pyJsonLoadsExpr(s.entryActions)},`)
    .join("\n");

  const imports: string[] = [
    '"""Регистрация обработчиков и сцен (BotSpec → aiogram)."""',
    "from __future__ import annotations",
    "",
    "import json",
    "import logging",
    "import re",
    "",
    "import httpx",
    "from aiogram import BaseMiddleware, Dispatcher, F",
    "from aiogram.filters import Command",
    "from aiogram.types import (",
    "    CallbackQuery,",
    "    InlineKeyboardButton,",
    "    InlineKeyboardMarkup,",
    "    KeyboardButton,",
    "    Message,",
    "    ReplyKeyboardMarkup,",
    ")",
    "",
    "from storage import Storage",
  ];
  if (spec.integrations.some((i) => i.kind === "google_sheets")) {
    imports.push("from integrations.sheets import append_row");
  }
  if (spec.integrations.some((i) => i.kind === "yookassa")) {
    imports.push("from integrations.yookassa import create_payment");
  }
  if (spec.integrations.some((i) => i.kind === "openai_chat")) {
    imports.push("from integrations.openai import ask_ai");
  }
  imports.push("");

  const handlersCode = spec.scenes
    .flatMap((s) => s.handlers.map((h) => ({ scene: s, handler: h })))
    .sort((a, b) => triggerPriority(a.handler.trigger.type) - triggerPriority(b.handler.trigger.type))
    .map(({ scene, handler }) => renderHandlerRegistrationPy(spec, scene, handler))
    .join("\n");

  const runActionBranches = buildRunActionBranches(spec);

  return `${imports.join("\n")}

logger = logging.getLogger(__name__)

ENTRY_SCENE_ACTIONS: dict[str, list] = {
${sceneEntries}
}


class SessionMiddleware(BaseMiddleware):
    def __init__(self, default_scene: str) -> None:
        super().__init__()
        self._default_scene = default_scene
        self._sessions: dict[int, dict] = {}

    async def __call__(self, handler, event, data):
        user = getattr(event, "from_user", None)
        if user is not None:
            uid = user.id
            if uid not in self._sessions:
                self._sessions[uid] = {"scene": self._default_scene, "storage": {}}
            data["session"] = self._sessions[uid]
        return await handler(event, data)


def _target_message(ev: Message | CallbackQuery) -> Message:
    if isinstance(ev, Message):
        return ev
    m = ev.message
    if m is None:
        raise RuntimeError("callback without message")
    return m


async def render_blocks(message: Message, blocks: list) -> None:
    pending_keyboard = None
    for block in blocks:
        if block["type"] == "inline_keyboard":
            out_rows = []
            for row in block["rows"]:
                row_btns = []
                for b in row:
                    if b.get("url"):
                        row_btns.append(InlineKeyboardButton(text=b["text"], url=b["url"]))
                    else:
                        row_btns.append(
                            InlineKeyboardButton(
                                text=b["text"],
                                callback_data=b.get("callbackData") or b["text"],
                            )
                        )
                out_rows.append(row_btns)
            pending_keyboard = InlineKeyboardMarkup(inline_keyboard=out_rows)
            continue
        if block["type"] == "reply_keyboard":
            out_rows = [[KeyboardButton(text=t) for t in row] for row in block["rows"]]
            pending_keyboard = ReplyKeyboardMarkup(
                keyboard=out_rows,
                resize_keyboard=bool(block.get("resize")),
                one_time_keyboard=bool(block.get("oneTime")),
            )
            continue
        reply_markup = pending_keyboard
        pending_keyboard = None
        parse_mode = None
        if block.get("parseMode") == "html":
            parse_mode = "HTML"
        elif block.get("parseMode") == "markdown":
            parse_mode = "MarkdownV2"
        if block["type"] == "text":
            await message.answer(block["text"], parse_mode=parse_mode, reply_markup=reply_markup)
        elif block["type"] == "photo" and (block.get("url") or block.get("fileId")):
            await message.answer_photo(
                block.get("fileId") or block["url"],
                caption=block.get("caption"),
                reply_markup=reply_markup,
            )
        elif block["type"] == "video" and (block.get("url") or block.get("fileId")):
            await message.answer_video(
                block.get("fileId") or block["url"],
                caption=block.get("caption"),
                reply_markup=reply_markup,
            )
        elif block["type"] == "audio" and (block.get("url") or block.get("fileId")):
            await message.answer_audio(
                block.get("fileId") or block["url"],
                caption=block.get("caption"),
                reply_markup=reply_markup,
            )
        elif block["type"] == "video_note" and (block.get("url") or block.get("fileId")):
            await message.answer_video_note(block.get("fileId") or block["url"])
        elif block["type"] == "sticker":
            await message.answer_sticker(block["fileId"])
        elif block["type"] == "document" and (block.get("url") or block.get("fileId")):
            await message.answer_document(
                block.get("fileId") or block["url"],
                caption=block.get("caption"),
                reply_markup=reply_markup,
            )


${"_tpl_re = re.compile(r\"\\{\\{(\\w+)\\}\\}\")\n\n"}def render_template(tpl: str, data: dict[str, str]) -> str:
    return _tpl_re.sub(lambda m: data.get(m.group(1), ""), tpl)


def register_handlers(dp: Dispatcher, storage: Storage, default_scene: str) -> None:
    dp.update.outer_middleware(SessionMiddleware(default_scene))

    async def enter_scene(message: Message, session: dict, scene_id: str) -> None:
        session["scene"] = scene_id
        actions = ENTRY_SCENE_ACTIONS.get(scene_id)
        if actions:
            for action in actions:
                await run_action(message, session, action)

    async def run_action(message: Message, session: dict, action: dict) -> None:
        uid = message.from_user.id if message.from_user else 0
        t = action["type"]
        if t == "send":
            await render_blocks(message, action["blocks"])
        elif t == "save_to_storage":
            value = ""
            vf = action.get("valueFrom")
            if vf == "last_message":
                value = message.text or ""
            elif vf == "user_id":
                value = str(uid)
            elif vf == "username":
                value = message.from_user.username or "" if message.from_user else ""
            elif vf == "full_name":
                if message.from_user:
                    parts = [message.from_user.first_name or "", message.from_user.last_name or ""]
                    value = " ".join(p for p in parts if p).strip()
            elif vf == "phone" and message.contact:
                value = message.contact.phone_number or ""
            await storage.set(uid, action["key"], value)
            session["storage"][action["key"]] = value
        elif t == "ask":
            session["storage"]["_awaiting"] = action["storeAs"]
            await message.answer(action["question"])
        elif t == "goto_scene":
            await enter_scene(message, session, action["sceneId"])
        elif t == "http_request":
            try:
                body = None
                if action.get("bodyTemplate"):
                    body = render_template(action["bodyTemplate"], session["storage"])
                async with httpx.AsyncClient(timeout=30.0) as client:
                    await client.request(
                        action.get("method") or "POST",
                        action["url"],
                        headers={"content-type": "application/json", **(action.get("headers") or {})},
                        content=body,
                    )
            except Exception as e:
                logger.exception("http_request failed: %s", e)
${runActionBranches}

${handlersCode}
`;
}

function renderHandlerRegistrationPy(spec: BotSpec, scene: Scene, handler: Handler): string {
  const actionsExpr = pyJsonLoadsExpr(handler.actions);
  const runAll = `
        actions = ${actionsExpr}
        msg = _target_message(event)
        for action in actions:
            await run_action(msg, session, action)
`;

  const trigger = handler.trigger;
  const sceneGate =
    trigger.type === "command"
      ? ""
      : `
        if session.get("scene") != ${JSON.stringify(scene.id)}:
            return
`;

  switch (trigger.type) {
    case "command":
      return `
    @dp.message(Command(${JSON.stringify(trigger.command)}))
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        session["scene"] = ${JSON.stringify(scene.id)}
        ${runAll}`;
    case "callback_query":
      return `
    @dp.callback_query(F.data == ${JSON.stringify(trigger.data)})
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: CallbackQuery, session: dict) -> None:
        await event.answer()
        ${runAll}`;
    case "text_exact":
      return `
    @dp.message(F.text == ${JSON.stringify(trigger.text)})
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        ${runAll.replace("msg = _target_message(event)", "msg = event")}`;
    case "text_contains": {
      const pattern = "(?i)" + trigger.keywords.map((k) => escapeRegex(k)).join("|");
      const pyPattern = JSON.stringify(pattern);
      return `
    @dp.message(F.text.func(lambda text: bool(text and re.search(${pyPattern}, text))))
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        ${runAll.replace("msg = _target_message(event)", "msg = event")}`;
    }
    case "any_text":
      return `
    @dp.message(F.text)
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        msg = event
        awaiting = session["storage"].get("_awaiting")
        if awaiting and event.from_user:
            session["storage"][awaiting] = msg.text or ""
            await storage.set(event.from_user.id, awaiting, msg.text or "")
            session["storage"]["_awaiting"] = ""
        actions = ${actionsExpr}
        for action in actions:
            await run_action(msg, session, action)`;
    case "photo":
      return `
    @dp.message(F.photo)
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        ${runAll.replace("msg = _target_message(event)", "msg = event")}`;
    case "contact":
      return `
    @dp.message(F.contact)
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        ${runAll.replace("msg = _target_message(event)", "msg = event")}`;
    case "location":
      return `
    @dp.message(F.location)
    async def _h_${scene.id}_${sanitizeId(handler.id)}(event: Message, session: dict) -> None:
        ${sceneGate}
        ${runAll.replace("msg = _target_message(event)", "msg = event")}`;
    default:
      return "";
  }
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, "_");
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderYookassaPy(): string {
  return `"""ЮKassa: создание платежа (redirect confirmation)."""
import base64
import os
import uuid

import httpx


async def create_payment(amount_rub: float, description: str) -> str:
    shop_id = os.environ.get("YOOKASSA_SHOP_ID")
    secret = os.environ.get("YOOKASSA_SECRET_KEY")
    if not shop_id or not secret:
        raise RuntimeError("YooKassa credentials missing")
    idempotence_key = str(uuid.uuid4())
    auth = base64.b64encode(f"{shop_id}:{secret}".encode()).decode()
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.post(
            "https://api.yookassa.ru/v3/payments",
            headers={
                "Authorization": f"Basic {auth}",
                "Idempotence-Key": idempotence_key,
                "Content-Type": "application/json",
            },
            json={
                "amount": {"value": f"{amount_rub:.2f}", "currency": "RUB"},
                "capture": True,
                "description": description,
                "confirmation": {"type": "redirect", "return_url": "https://t.me/"},
            },
        )
    r.raise_for_status()
    data = r.json()
    return str(data["confirmation"]["confirmation_url"])
`;
}

function renderSheetsPy(): string {
  return `"""Google Sheets: добавление строки."""
import asyncio
import json
import os

from google.oauth2 import service_account
from googleapiclient.discovery import build


def _append_row_sync(spreadsheet_id: str, sheet_name: str, values: list[str]) -> None:
    creds_json = os.environ.get("GOOGLE_SHEETS_CREDENTIALS")
    if not creds_json:
        raise RuntimeError("GOOGLE_SHEETS_CREDENTIALS missing")
    info = json.loads(creds_json)
    creds = service_account.Credentials.from_service_account_info(
        info,
        scopes=["https://www.googleapis.com/auth/spreadsheets"],
    )
    service = build("sheets", "v4", credentials=creds, cache_discovery=False)
    service.spreadsheets().values().append(
        spreadsheetId=spreadsheet_id,
        range=f"{sheet_name}!A:Z",
        valueInputOption="USER_ENTERED",
        body={"values": [values]},
    ).execute()


async def append_row(spreadsheet_id: str, sheet_name: str, values: list[str]) -> None:
    await asyncio.to_thread(_append_row_sync, spreadsheet_id, sheet_name, values)
`;
}

function renderOpenAiPy(): string {
  return `"""OpenAI chat (AsyncOpenAI)."""
import os

from openai import AsyncOpenAI

_client: AsyncOpenAI | None = None


def _client_v() -> AsyncOpenAI:
    global _client
    if _client is None:
        _client = AsyncOpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
    return _client


async def ask_ai(system_prompt: str, user_message: str, temperature: float = 0.7) -> str:
    model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
    resp = await _client_v().chat.completions.create(
        model=model,
        temperature=temperature,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
    )
    return ((resp.choices[0].message.content or "")).strip()
`;
}

function renderWebhookPy(): string {
  return `"""Исходящий HTTP POST (JSON)."""
import httpx


async def send_webhook(url: str, payload: object) -> None:
    async with httpx.AsyncClient(timeout=30.0) as client:
        await client.post(url, json=payload, headers={"content-type": "application/json"})
`;
}