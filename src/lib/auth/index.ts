import { betterAuth } from "better-auth";
import type { BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { captcha, haveIBeenPwned, twoFactor } from "better-auth/plugins";
import { db, schema } from "../db";
import { env } from "../env";
import { getPasswordPolicyError } from "./password-policy";

const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim();

const securityPlugins: BetterAuthPlugin[] = [];

if (turnstileSecret) {
  securityPlugins.push(
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: turnstileSecret,
    })
  );
}

securityPlugins.push(
  haveIBeenPwned({
    /** В dev можно задать DISABLE_HIBP=1, чтобы не дергать api.pwnedpasswords.com */
    enabled: process.env.DISABLE_HIBP !== "1",
  }),
  twoFactor({
    issuer: "BotForge",
  })
);

export const auth = betterAuth({
  appName: "BotForge",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      twoFactor: schema.twoFactor,
      rateLimit: schema.rateLimit,
    },
  }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.NEXT_PUBLIC_APP_URL],
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 120,
    max: 80,
    customRules: {
      "/sign-in/email": { window: 900, max: 25 },
      "/sign-up/email": { window: 3600, max: 8 },
      "/request-password-reset": { window: 3600, max: 5 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const path = ctx.path;
      if (!ctx.request || ctx.request.method !== "POST") return;

      if (path === "/sign-up/email") {
        let body: { password?: string; email?: string };
        try {
          body = await ctx.request.clone().json();
        } catch {
          return;
        }
        if (body.password) {
          const err = getPasswordPolicyError(body.password, body.email);
          if (err) throw APIError.from("BAD_REQUEST", { message: err, code: "WEAK_PASSWORD" });
        }
      }
    }),
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 12,
    maxPasswordLength: 128,
  },
  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 4,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  advanced: {
    cookiePrefix: "botforge",
    useSecureCookies: env.NODE_ENV === "production",
    ipAddress: {
      ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"],
    },
  },
  plugins: [...securityPlugins, nextCookies()],
});

export type Auth = typeof auth;
