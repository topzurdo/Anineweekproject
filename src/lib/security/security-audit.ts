import { db, schema } from "../db";

export type AuditSeverity = "info" | "warn" | "deny";

/**
 * Журнал событий безопасности (антиабьюз расследования). Ошибки персиста не пробрасываем.
 */
export function logSecurityEvent(args: {
  route: string;
  action: string;
  userId?: string | null;
  ip?: string;
  userAgent?: string | null;
  severity: AuditSeverity;
  meta?: Record<string, unknown>;
}): void {
  void (async () => {
    try {
      await db.insert(schema.securityAuditLog).values({
        route: args.route.slice(0, 256),
        action: args.action.slice(0, 128),
        userId: args.userId ?? null,
        ip: args.ip?.slice(0, 64),
        userAgent: args.userAgent?.slice(0, 512) ?? null,
        severity: args.severity,
        meta: args.meta ?? null,
      });
    } catch {
      /* */
    }
  })();
}
