-- Одноразовое обновление существующей БД (до агентной генерации / codegen-колонок).
-- Если `drizzle-kit push` недоступен, выполните этот файл вручную против вашей БД botforge.
-- Postgres 11+

ALTER TABLE "bot" ADD COLUMN IF NOT EXISTS "generated_project" jsonb;
ALTER TABLE "bot" ADD COLUMN IF NOT EXISTS "gemini_last_interaction_id" text;
ALTER TABLE "bot" ADD COLUMN IF NOT EXISTS "codegen_agent_log" text;
ALTER TABLE "bot" ADD COLUMN IF NOT EXISTS "codegen_verify_log" text;

ALTER TABLE "generation_job" ADD COLUMN IF NOT EXISTS "result_project" jsonb;
ALTER TABLE "generation_job" ADD COLUMN IF NOT EXISTS "agent_step_summary" text;
