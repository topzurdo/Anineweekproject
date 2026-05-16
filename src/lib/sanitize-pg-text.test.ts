import { describe, expect, it } from "vitest";
import { sanitizePgText } from "@/lib/sanitize-pg-text";

describe("sanitizePgText", () => {
  it("strips NUL bytes", () => {
    expect(sanitizePgText("a\0b")).toBe("ab");
  });

  it("truncates long strings", () => {
    const s = "x".repeat(100);
    expect(sanitizePgText(s, 10).length).toBe(10);
  });
});
