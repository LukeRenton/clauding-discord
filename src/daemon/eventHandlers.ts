import { pickSpinnerWord } from "../shared/spinnerWords.js";
import type { HookPayload, SessionState } from "../shared/types.js";
import { mapToolToAction } from "./activityMapping.js";
import type { SessionRegistry } from "./sessionRegistry.js";

export interface HandleResult {
  /** Presence should be recomputed/sent. */
  dirty: boolean;
  /** A session adopted a new cwd — the daemon should resolve its project/branch async. */
  cwdChanged?: { sessionId: string; cwd: string };
}

/** Adopt a cwd onto a session if it doesn't have one yet. Returns true if newly set. */
function adoptCwd(s: SessionState, cwd: string | undefined): boolean {
  if (cwd && !s.cwd) {
    s.cwd = cwd;
    return true;
  }
  return false;
}

/**
 * Apply one normalized hook event to the registry. Returns whether the visible presence changed
 * (so the daemon can avoid churning Discord on no-op events like PostToolUse).
 */
export function handleHookEvent(reg: SessionRegistry, payload: HookPayload, now: number): HandleResult {
  const { hookEventName, sessionId } = payload;
  if (!sessionId) return { dirty: false };

  switch (hookEventName) {
    case "SessionStart": {
      const s = reg.ensure(sessionId, now);
      s.sessionStartedAt = now;
      s.status = "active";
      s.currentAction = null;
      s.spinnerWord = pickSpinnerWord();
      if (payload.cwd) s.cwd = payload.cwd;
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: payload.cwd ? { sessionId, cwd: payload.cwd } : undefined };
    }

    case "UserPromptSubmit": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = { kind: "think", literalVerb: "Thinking" };
      s.spinnerWord = pickSpinnerWord();
      const adopted = adoptCwd(s, payload.cwd);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: adopted ? { sessionId, cwd: s.cwd } : undefined };
    }

    case "PreToolUse": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = mapToolToAction(payload.toolName, payload.toolInput);
      s.spinnerWord = pickSpinnerWord();
      const adopted = adoptCwd(s, payload.cwd);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: adopted ? { sessionId, cwd: s.cwd } : undefined };
    }

    // Tool finished: keep the last action, just refresh liveness/focus. No visible change.
    case "PostToolUse":
    case "PostToolUseFailure": {
      const s = reg.ensure(sessionId, now);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: false };
    }

    case "Notification": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = { kind: "wait", literalVerb: "Waiting for input" };
      s.spinnerWord = pickSpinnerWord();
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true };
    }

    case "SubagentStart": {
      const s = reg.ensure(sessionId, now);
      s.subagent = { type: payload.agentType ?? "subagent", depth: (s.subagent?.depth ?? 0) + 1 };
      s.lastActivityAt = now;
      return { dirty: false };
    }

    case "SubagentStop": {
      const s = reg.ensure(sessionId, now);
      const depth = Math.max(0, (s.subagent?.depth ?? 1) - 1);
      s.subagent = depth > 0 ? { type: s.subagent?.type ?? "subagent", depth } : undefined;
      s.lastActivityAt = now;
      return { dirty: false };
    }

    case "CwdChanged": {
      const s = reg.ensure(sessionId, now);
      const cwd = payload.newCwd ?? payload.cwd;
      if (cwd) s.cwd = cwd;
      s.lastActivityAt = now;
      return { dirty: true, cwdChanged: cwd ? { sessionId, cwd } : undefined };
    }

    case "Stop":
    case "StopFailure": {
      const s = reg.ensure(sessionId, now);
      s.status = "idle";
      s.currentAction = null;
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true };
    }

    case "SessionEnd": {
      const removed = reg.remove(sessionId);
      return { dirty: removed };
    }

    default:
      return { dirty: false };
  }
}
