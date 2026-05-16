CREATE TYPE "public"."bot_creation_job_status" AS ENUM('queued', 'processing', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."security_audit_severity" AS ENUM('info', 'warn', 'deny');--> statement-breakpoint
CREATE TABLE "bot_creation_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"organization_id" uuid NOT NULL,
	"status" "bot_creation_job_status" DEFAULT 'queued' NOT NULL,
	"payload" jsonb NOT NULL,
	"result" jsonb,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "security_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"route" text NOT NULL,
	"action" text NOT NULL,
	"user_id" text,
	"ip" text,
	"user_agent" text,
	"severity" "security_audit_severity" NOT NULL,
	"meta" jsonb
);
--> statement-breakpoint
ALTER TABLE "bot_mutation_ticket" ADD COLUMN "signing_key" text;--> statement-breakpoint
ALTER TABLE "bot_creation_job" ADD CONSTRAINT "bot_creation_job_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bot_creation_job_user_idx" ON "bot_creation_job" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bot_creation_job_status_idx" ON "bot_creation_job" USING btree ("status");--> statement-breakpoint
CREATE INDEX "security_audit_log_created_idx" ON "security_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "security_audit_log_user_idx" ON "security_audit_log" USING btree ("user_id");