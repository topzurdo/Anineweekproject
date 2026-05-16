import { describe, expect, it } from "vitest";
import {
  buildAllowedOriginsFromProcessEnv,
  isApiMutationMethod,
  isOriginAllowedForMutation,
  shouldCheckOriginForApiPath,
} from "@/lib/security/api-mutation-origin";

describe("api-mutation-origin", () => {
  it("detects mutation methods", () => {
    expect(isApiMutationMethod("POST")).toBe(true);
    expect(isApiMutationMethod("GET")).toBe(false);
  });

  it("skips webhook and auth paths", () => {
    expect(shouldCheckOriginForApiPath("/api/billing/webhook")).toBe(false);
    expect(shouldCheckOriginForApiPath("/api/auth/sign-in/email")).toBe(false);
    expect(shouldCheckOriginForApiPath("/api/bots")).toBe(true);
  });

  it("allows empty origin", () => {
    expect(isOriginAllowedForMutation(null, new Set(["https://x.com"]))).toBe(true);
  });

  it("rejects bad origin when header set", () => {
    const allowed = new Set(["https://app.example.com"]);
    expect(isOriginAllowedForMutation("https://evil.com", allowed)).toBe(false);
    expect(isOriginAllowedForMutation("https://app.example.com", allowed)).toBe(true);
  });

  it("builds origins from env", () => {
    const prevUrl = process.env.NEXT_PUBLIC_APP_URL;
    const prevExtra = process.env.EXTRA_ALLOWED_ORIGINS;
    process.env.NEXT_PUBLIC_APP_URL = "https://myapp.com";
    process.env.EXTRA_ALLOWED_ORIGINS = "https://b.com,https://c.com";
    const s = buildAllowedOriginsFromProcessEnv();
    expect(s.has("https://myapp.com")).toBe(true);
    expect(s.has("https://b.com")).toBe(true);
    expect(s.has("https://c.com")).toBe(true);
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevUrl;
    if (prevExtra === undefined) delete process.env.EXTRA_ALLOWED_ORIGINS;
    else process.env.EXTRA_ALLOWED_ORIGINS = prevExtra;
  });
});
