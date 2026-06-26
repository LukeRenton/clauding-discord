import { describe, expect, it } from "vitest";
import { SessionRegistry } from "../src/daemon/sessionRegistry.js";

const STALE = 20 * 60 * 1000;

describe("SessionRegistry", () => {
  it("creates sessions on ensure and counts them", () => {
    const reg = new SessionRegistry(STALE);
    reg.ensure("a", 1000);
    reg.ensure("b", 1000);
    expect(reg.liveCount()).toBe(2);
    expect(reg.activeCount()).toBe(2); // default status is active
  });

  it("focuses the most-recently-active session", () => {
    const reg = new SessionRegistry(STALE);
    const a = reg.ensure("a", 1000);
    const b = reg.ensure("b", 1000);
    a.lastActivityAt = 5000;
    b.lastActivityAt = 9000;
    expect(reg.focused()?.sessionId).toBe("b");
    a.lastActivityAt = 10_000;
    expect(reg.focused()?.sessionId).toBe("a");
  });

  it("breaks focus ties by the newer session", () => {
    const reg = new SessionRegistry(STALE);
    const a = reg.ensure("a", 1000);
    const b = reg.ensure("b", 2000);
    a.lastActivityAt = b.lastActivityAt = 5000;
    expect(reg.focused()?.sessionId).toBe("b"); // newer sessionStartedAt
  });

  it("prunes stale sessions and excludes them from counts", () => {
    const reg = new SessionRegistry(STALE);
    const a = reg.ensure("a", 1000);
    const b = reg.ensure("b", 1000);
    a.lastActivityAt = 1000;
    b.lastActivityAt = 1_000_000;
    const removed = reg.prune(1000 + STALE + 1);
    expect(removed).toBe(1);
    expect(reg.liveCount()).toBe(1);
    expect(reg.focused()?.sessionId).toBe("b");
  });

  it("counts only active sessions for activeCount", () => {
    const reg = new SessionRegistry(STALE);
    reg.ensure("a", 1000).status = "idle";
    reg.ensure("b", 1000).status = "active";
    expect(reg.liveCount()).toBe(2);
    expect(reg.activeCount()).toBe(1);
  });
});
