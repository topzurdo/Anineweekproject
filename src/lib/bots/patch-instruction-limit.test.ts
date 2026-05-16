import { describe, expect, it } from "vitest";
import { MAX_BOT_PATCH_INSTRUCTION_CHARS, USER_PROMPT_MAX_CHARS } from "./patch-instruction-limit";

describe("patch-instruction-limit", () => {
  it("keeps prompt limits aligned", () => {
    expect(USER_PROMPT_MAX_CHARS).toBe(MAX_BOT_PATCH_INSTRUCTION_CHARS);
    expect(MAX_BOT_PATCH_INSTRUCTION_CHARS).toBeGreaterThan(5000);
  });
});
