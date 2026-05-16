CREATE TABLE "api_replay_nonce" (
	"nonce_hash" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"user_hint" text
);
--> statement-breakpoint
CREATE TABLE "bot_mutation_ticket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"minted_ip" text,
	"minted_user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_mutation_ticket_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "bot_mutation_ticket" ADD CONSTRAINT "bot_mutation_ticket_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_replay_nonce_expires_idx" ON "api_replay_nonce" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "bot_mutation_ticket_user_idx" ON "bot_mutation_ticket" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bot_mutation_ticket_expires_idx" ON "bot_mutation_ticket" USING btree ("expires_at");