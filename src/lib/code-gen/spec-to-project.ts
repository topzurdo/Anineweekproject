import type { BotSpec } from "../schemas/bot-spec";
import type { GeneratedBotProject } from "../schemas/generated-bot-project";
import { generateBotProject } from "./index";

/** Legacy: детерминированная сборка Python-проекта из BotSpec (шаблоны). */
export function botSpecToGeneratedProject(spec: BotSpec, botId: string): GeneratedBotProject {
  const gp = generateBotProject(spec, botId);
  return {
    version: "1.0",
    name: spec.name,
    description: spec.description,
    summary: `Собрано из BotSpec (шаблон): ${spec.scenes.length} сцен`,
    python: "3.12",
    entrypoint: "main.py",
    files: gp.files.map((f) => ({ path: f.path, content: f.content })),
  };
}
