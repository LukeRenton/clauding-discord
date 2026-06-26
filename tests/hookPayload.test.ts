import { describe, expect, it } from "vitest";
import { normalizeHookPayload } from "../src/shared/hookPayload.js";

describe("normalizeHookPayload", () => {
  it("normalizes snake_case fields", () => {
    const p = normalizeHookPayload({
      hook_event_name: "PreToolUse",
      session_id: "abc",
      cwd: "/proj",
      tool_name: "Edit",
      tool_input: { file_path: "x.ts" },
    });
    expect(p).toMatchObject({
      hookEventName: "PreToolUse",
      sessionId: "abc",
      cwd: "/proj",
      toolName: "Edit",
      toolInput: { file_path: "x.ts" },
    });
  });

  it("also accepts camelCase and ignores unknown keys", () => {
    const p = normalizeHookPayload({ hookEventName: "Stop", sessionId: "z", somethingNew: 42 });
    expect(p?.hookEventName).toBe("Stop");
    expect(p?.sessionId).toBe("z");
  });

  it("returns null without an event name or for non-objects", () => {
    expect(normalizeHookPayload({ session_id: "x" })).toBeNull();
    expect(normalizeHookPayload("nope")).toBeNull();
    expect(normalizeHookPayload(null)).toBeNull();
  });
});
