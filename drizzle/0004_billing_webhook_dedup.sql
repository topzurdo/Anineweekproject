CREATE TABLE IF NOT EXISTS "billing_webhook_dedup" (
	"payment_id" text PRIMARY KEY NOT NULL,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "billing_webhook_dedup_processed_idx" ON "billing_webhook_dedup" ("processed_at");
