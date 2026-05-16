import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  bigint,
  jsonb,
  uuid,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ============================================================================
// Better-Auth required tables
// ============================================================================

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailIdx: index("user_email_idx").on(t.email),
  })
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => ({
    userIdx: index("session_user_idx").on(t.userId),
  })
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("account_user_idx").on(t.userId),
    providerAccountIdx: uniqueIndex("account_provider_account_idx").on(t.providerId, t.accountId),
  })
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    identifierIdx: index("verification_identifier_idx").on(t.identifier),
  })
);

/** Better Auth: TOTP / backup codes (plugin two-factor) */
export const twoFactor = pgTable(
  "two_factor",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    verified: boolean("verified").notNull().default(true),
  },
  (t) => ({
    userIdx: index("two_factor_user_idx").on(t.userId),
  })
);

/** Better Auth: per-IP / per-route rate limit counters */
export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (t) => ({
    keyUnique: uniqueIndex("rate_limit_key_unique").on(t.key),
  })
);

/** Одноразовый билет для POST /api/bots (replay старого fetch без свежего токена невозможен). */
export const botMutationTicket = pgTable(
  "bot_mutation_ticket",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    mintedIp: text("minted_ip"),
    mintedUserAgent: text("minted_user_agent"),
    /** Ключ HMAC для канонической строки запроса (короткий жизненный цикл, очищается при consume). */
    signingKey: text("signing_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("bot_mutation_ticket_user_idx").on(t.userId),
    expiresIdx: index("bot_mutation_ticket_expires_idx").on(t.expiresAt),
  })
);

/**
 * Глобальный nonce заголовка X-BotForge-Replay-Nonce: повтор того же nonce в TTL → отказ (SETNX-семантика в PG).
 */
export const apiReplayNonce = pgTable(
  "api_replay_nonce",
  {
    nonceHash: text("nonce_hash").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Для аудита и привязки к лимитам (не FK — nonce может быть от анонима при других роутах позже). */
    userHint: text("user_hint"),
  },
  (t) => ({
    expiresIdx: index("api_replay_nonce_expires_idx").on(t.expiresAt),
  })
);

export const securityAuditSeverityEnum = pgEnum("security_audit_severity", ["info", "warn", "deny"]);

export const securityAuditLog = pgTable(
  "security_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    route: text("route").notNull(),
    action: text("action").notNull(),
    userId: text("user_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    severity: securityAuditSeverityEnum("severity").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown> | null>(),
  },
  (t) => ({
    createdIdx: index("security_audit_log_created_idx").on(t.createdAt),
    userIdx: index("security_audit_log_user_idx").on(t.userId),
  })
);

export const planEnum = pgEnum("plan", ["free", "start", "pro", "business", "enterprise"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "incomplete",
]);
export const botStatusEnum = pgEnum("bot_status", [
  "draft",
  "generating",
  "deploying",
  "running",
  "stopped",
  "failed",
  "repairing",
]);
export const deploymentStatusEnum = pgEnum("deployment_status", [
  "queued",
  "building",
  "deploying",
  "live",
  "failed",
  "rolled_back",
]);
export const channelEnum = pgEnum("channel", ["telegram", "max", "vk", "discord", "whatsapp"]);

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    plan: planEnum("plan").notNull().default("free"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdx: index("organization_owner_idx").on(t.ownerId),
  })
);

export const botCreationJobStatusEnum = pgEnum("bot_creation_job_status", [
  "queued",
  "processing",
  "succeeded",
  "failed",
]);

export const botCreationJob = pgTable(
  "bot_creation_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    status: botCreationJobStatusEnum("status").notNull().default("queued"),
    payload: jsonb("payload")
      .$type<{
        prompt?: string;
        templateId?: string;
        name?: string;
        idempotencyKey?: string | null;
      }>()
      .notNull(),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("bot_creation_job_user_idx").on(t.userId),
    statusIdx: index("bot_creation_job_status_idx").on(t.status),
  })
);

export const subscription = pgTable(
  "subscription",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    plan: planEnum("plan").notNull(),
    status: subscriptionStatusEnum("status").notNull().default("trialing"),
    yookassaPaymentMethodId: text("yookassa_payment_method_id"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("subscription_org_idx").on(t.organizationId),
  })
);

/** Идемпотентность webhook ЮKassa: один payment_id — одна успешная финализация подписки. */
export const billingWebhookDedup = pgTable(
  "billing_webhook_dedup",
  {
    paymentId: text("payment_id").primaryKey(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    processedIdx: index("billing_webhook_dedup_processed_idx").on(t.processedAt),
  })
);

export const bot = pgTable(
  "bot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description"),
    channel: channelEnum("channel").notNull().default("telegram"),
    status: botStatusEnum("status").notNull().default("draft"),
    // Encrypted bot token (decrypted only when needed for deployment)
    encryptedToken: text("encrypted_token"),
    // BotSpec JSON — legacy / шаблоны; для prompt-генерации может быть null
    spec: jsonb("spec").$type<unknown>(),
    /** Сгенерированный агентом Python-проект (файлы) */
    generatedProject: jsonb("generated_project").$type<unknown>(),
    /** Последний interaction id Gemini (цепочка правок / sandbox retry) */
    geminiLastInteractionId: text("gemini_last_interaction_id"),
    /** Последний краткий лог шагов агента (UI) */
    codegenAgentLog: text("codegen_agent_log"),
    /** Последний лог проверки Docker (UI) */
    codegenVerifyLog: text("codegen_verify_log"),
    // Текущая активная версия (deployment id)
    currentDeploymentId: uuid("current_deployment_id"),
    // Git repo path / identifier
    repoPath: text("repo_path"),
    // Стартовое описание от пользователя
    promptSummary: text("prompt_summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("bot_org_idx").on(t.organizationId),
    statusIdx: index("bot_status_idx").on(t.status),
  })
);

export const deployment = pgTable(
  "deployment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    botId: uuid("bot_id")
      .notNull()
      .references(() => bot.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: deploymentStatusEnum("status").notNull().default("queued"),
    commitSha: text("commit_sha"),
    containerId: text("container_id"),
    webhookUrl: text("webhook_url"),
    spec: jsonb("spec").$type<unknown>(),
    logs: text("logs"),
    errorMessage: text("error_message"),
    deployedAt: timestamp("deployed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    botIdx: index("deployment_bot_idx").on(t.botId),
    statusIdx: index("deployment_status_idx").on(t.status),
  })
);

export const botMetric = pgTable(
  "bot_metric",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    botId: uuid("bot_id")
      .notNull()
      .references(() => bot.id, { onDelete: "cascade" }),
    day: timestamp("day", { withTimezone: true }).notNull(),
    messagesIn: integer("messages_in").notNull().default(0),
    messagesOut: integer("messages_out").notNull().default(0),
    activeUsers: integer("active_users").notNull().default(0),
    errors: integer("errors").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    botDayIdx: uniqueIndex("bot_metric_bot_day_idx").on(t.botId, t.day),
  })
);

export const generationJob = pgTable(
  "generation_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    botId: uuid("bot_id").references(() => bot.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    status: text("status").notNull().default("queued"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cachedTokens: integer("cached_tokens"),
    modelUsed: text("model_used"),
    durationMs: integer("duration_ms"),
    resultSpec: jsonb("result_spec").$type<unknown>(),
    /** Результат агентной генерации (GeneratedBotProject) */
    resultProject: jsonb("result_project").$type<unknown>(),
    agentStepSummary: text("agent_step_summary"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    botIdx: index("generation_job_bot_idx").on(t.botId),
    userIdx: index("generation_job_user_idx").on(t.userId),
  })
);

// ============================================================================
// Relations
// ============================================================================

export const userRelations = relations(user, ({ many }) => ({
  organizations: many(organization),
  sessions: many(session),
  accounts: many(account),
  twoFactors: many(twoFactor),
}));

export const twoFactorRelations = relations(twoFactor, ({ one }) => ({
  user: one(user, {
    fields: [twoFactor.userId],
    references: [user.id],
  }),
}));

export const organizationRelations = relations(organization, ({ one, many }) => ({
  owner: one(user, {
    fields: [organization.ownerId],
    references: [user.id],
  }),
  subscription: one(subscription),
  bots: many(bot),
}));

export const subscriptionRelations = relations(subscription, ({ one }) => ({
  organization: one(organization, {
    fields: [subscription.organizationId],
    references: [organization.id],
  }),
}));

export const botRelations = relations(bot, ({ one, many }) => ({
  organization: one(organization, {
    fields: [bot.organizationId],
    references: [organization.id],
  }),
  creator: one(user, {
    fields: [bot.createdBy],
    references: [user.id],
  }),
  deployments: many(deployment),
  metrics: many(botMetric),
  generationJobs: many(generationJob),
}));

export const deploymentRelations = relations(deployment, ({ one }) => ({
  bot: one(bot, {
    fields: [deployment.botId],
    references: [bot.id],
  }),
}));

// ============================================================================
// Types
// ============================================================================

export type User = typeof user.$inferSelect;
export type Session = typeof session.$inferSelect;
export type Organization = typeof organization.$inferSelect;
export type Subscription = typeof subscription.$inferSelect;
export type Bot = typeof bot.$inferSelect;
export type Deployment = typeof deployment.$inferSelect;
export type BotMetric = typeof botMetric.$inferSelect;
export type GenerationJob = typeof generationJob.$inferSelect;

export type NewBot = typeof bot.$inferInsert;
export type NewDeployment = typeof deployment.$inferInsert;
export type Plan = (typeof planEnum.enumValues)[number];
export type BotStatus = (typeof botStatusEnum.enumValues)[number];
export type DeploymentStatus = (typeof deploymentStatusEnum.enumValues)[number];
export type Channel = (typeof channelEnum.enumValues)[number];
