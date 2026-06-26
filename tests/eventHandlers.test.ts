import { describe, expect, it } from "vitest";
import { handleHookEvent } from "../src/daemon/eventHandlers.js";
import { SessionRegistry } from "../src/daemon/sessionRegistry.js";

function reg() {
  return new SessionRegistry(20 * 60 * 1000);
}

describe("handleHookEvent", () => {
  it("ignores events without a session id", () => {
    const r = reg();
    expect(handleHookEvent(r, { hookEventName: "PreToolUse" }, 1).dirty).toBe(false);
    expect(r.liveCount()).toBe(0);
  });

  it("registers a session on SessionStart and flags cwd resolution", () => {
    const r = reg();
    const res = handleHookEvent(
      r,
      { hookEventName: "SessionStart", sessionId: "a", cwd: "/proj" },
      1000,
    );
    expect(res.dirty).toBe(true);
    expect(res.cwdChanged).toEqual({ sessionId: "a", cwd: "/proj" });
    const s = r.get("a")!;
    expect(s.sessionStartedAt).toBe(1000);
    expect(s.status).toBe("active");
  });

  it("sets the current action on PreToolUse (dirty) and keeps it on PostToolUse (not dirty)", () => {
    const r = reg();
    handleHookEvent(r, { hookEventName: "PreToolUse", sessionId: "a", toolName: "Read", toolInput: { file_path: "x.ts" } }, 10);
    expect(r.get("a")!.currentAction).toMatchObject({ kind: "read", target: "x.ts" });

    const post = handleHookEvent(r, { hookEventName: "PostToolUse", sessionId: "a" }, 20);
    expect(post.dirty).toBe(false);
    expect(r.get("a")!.currentAction?.kind).toBe("read"); // action retained
    expect(r.get("a")!.lastActivityAt).toBe(20); // liveness bumped
  });

  it("marks idle on Stop and removes on SessionEnd", () => {
    const r = reg();
    handleHookEvent(r, { hookEventName: "PreToolUse", sessionId: "a", toolName: "Edit", toolInput: { file_path: "x" } }, 10);
    const stop = handleHookEvent(r, { hookEventName: "Stop", sessionId: "a" }, 30);
    expect(stop.dirty).toBe(true);
    expect(r.get("a")!.status).toBe("idle");
    expect(r.get("a")!.currentAction).toBeNull();

    const end = handleHookEvent(r, { hookEventName: "SessionEnd", sessionId: "a" }, 40);
    expect(end.dirty).toBe(true);
    expect(r.get("a")).toBeUndefined();
  });

  it("refreshes the spinner word on each tool transition", () => {
    const r = reg();
    handleHookEvent(r, { hookEventName: "PreToolUse", sessionId: "a", toolName: "Read", toolInput: {} }, 10);
    const words = new Set<string>();
    for (let i = 0; i < 20; i++) {
      handleHookEvent(r, { hookEventName: "PreToolUse", sessionId: "a", toolName: "Read", toolInput: {} }, 10 + i);
      words.add(r.get("a")!.spinnerWord);
    }
    expect(words.size).toBeGreaterThan(1); // it actually cycles
  });
});
