import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/shared/config.js";
import type { ActionKind, AppConfig, SessionState } from "../src/shared/types.js";
import { composePresence } from "../src/daemon/presenceComposer.js";

const ALL_KINDS: ActionKind[] = [
  "edit", "read", "git", "test", "build", "package", "terminal", "search",
  "web", "robot", "list", "plug", "wait", "idle", "think", "claude",
];
const FILLED_ICONS = Object.fromEntries(ALL_KINDS.map((k) => [k, k])) as Record<ActionKind, string>;

function cfg(over: Partial<AppConfig> = {}): AppConfig {
  // Most assertions check image fields, so enable images with configured keys by default in tests.
  return { ...DEFAULT_CONFIG, showImages: true, assets: { large: "claude", icons: FILLED_ICONS }, ...over };
}

function session(over: Partial<SessionState> = {}): SessionState {
  return {
    sessionId: "s",
    cwd: "/proj",
    projectName: "proj",
    status: "active",
    currentAction: { target: "app.ts", kind: "edit", literalVerb: "Editing" },
    spinnerWord: "Finagling",
    lastActivityAt: 1000,
    sessionStartedAt: 500,
    lastEventName: "PreToolUse",
    ...over,
  };
}

describe("composePresence", () => {
  it("returns null when there are no sessions", () => {
    expect(composePresence({ focused: undefined, liveCount: 0, activeCount: 0, config: cfg() })).toBeNull();
  });

  it("uses the spinner word as the verb plus the target (single terminal)", () => {
    const a = composePresence({ focused: session(), liveCount: 1, activeCount: 1, config: cfg() });
    expect(a?.details).toBe("Finagling app.ts");
    expect(a?.state).toBe("in proj");
    expect(a?.smallImageText).toBe("Editing"); // literal verb preserved for the tooltip
    expect(a?.partySize).toBeUndefined(); // no party for a single terminal
    expect(a?.startTimestamp).toBe(500);
  });

  it("adds the terminal aggregate and party for multiple sessions", () => {
    const a = composePresence({ focused: session(), liveCount: 4, activeCount: 3, config: cfg() });
    expect(a?.state).toBe("in proj · 4 terminals");
    expect(a?.partySize).toBe(3);
    expect(a?.partyMax).toBe(4);
  });

  it("shows 'Idle in {project}' when the focused session is idle", () => {
    const idle = session({ status: "idle", currentAction: null });
    const a = composePresence({ focused: idle, liveCount: 2, activeCount: 0, config: cfg() });
    expect(a?.details).toBe("Idle in proj");
    expect(a?.state).toBe("2 terminals");
    expect(a?.smallImageText).toBe("Idle");
  });

  it("clears the presence when idle and idleBehavior is 'clear'", () => {
    const idle = session({ status: "idle", currentAction: null });
    const a = composePresence({ focused: idle, liveCount: 1, activeCount: 0, config: cfg({ idleBehavior: "clear" }) });
    expect(a).toBeNull();
  });

  it("redacts file names under 'project' privacy", () => {
    const a = composePresence({ focused: session(), liveCount: 1, activeCount: 1, config: cfg({ privacy: "project" }) });
    expect(a?.details).toBe("Finagling a file");
    expect(a?.largeImageText).toBe("proj");
  });

  it("reveals nothing under 'generic' privacy", () => {
    const a = composePresence({ focused: session(), liveCount: 2, activeCount: 1, config: cfg({ privacy: "generic" }) });
    expect(a?.details).toBe("Working in Claude Code");
    expect(a?.state).toBe("2 terminals");
    expect(a?.largeImageText).toBe("Claude Code");
  });

  it("uses literal verbs when verbStyle is 'literal'", () => {
    const a = composePresence({ focused: session(), liveCount: 1, activeCount: 1, config: cfg({ verbStyle: "literal" }) });
    expect(a?.details).toBe("Editing app.ts");
  });

  it("includes git branch in the large image text when present", () => {
    const a = composePresence({ focused: session({ gitBranch: "feature/x" }), liveCount: 1, activeCount: 1, config: cfg() });
    expect(a?.largeImageText).toBe("proj • feature/x");
  });

  it("omits all image fields when showImages is false (default)", () => {
    const a = composePresence({ focused: session(), liveCount: 1, activeCount: 1, config: cfg({ showImages: false }) });
    expect(a?.details).toBe("Finagling app.ts");
    expect(a?.largeImageKey).toBeUndefined();
    expect(a?.smallImageKey).toBeUndefined();
    expect(a?.largeImageText).toBeUndefined();
  });
});
