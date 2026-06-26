import type { SessionState } from "../shared/types.js";

/**
 * Holds all known Claude Code sessions keyed by session_id. Pure in-memory data structure:
 * no I/O, no timers — the daemon drives pruning and reads derived values.
 */
export class SessionRegistry {
  private readonly sessions = new Map<string, SessionState>();

  constructor(private readonly staleSessionMs: number) {}

  get(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  all(): SessionState[] {
    return [...this.sessions.values()];
  }

  /** Get the session, creating a default one if this is the first time we've seen the id. */
  ensure(sessionId: string, now: number): SessionState {
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = {
        sessionId,
        cwd: "",
        projectName: "",
        status: "active",
        currentAction: null,
        spinnerWord: "Working",
        lastActivityAt: now,
        sessionStartedAt: now,
        lastEventName: "",
      };
      this.sessions.set(sessionId, s);
    }
    return s;
  }

  remove(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /** Drop sessions whose last activity is older than the stale threshold. Returns count removed. */
  prune(now: number): number {
    let removed = 0;
    for (const [id, s] of this.sessions) {
      if (now - s.lastActivityAt > this.staleSessionMs) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }

  /** The focused session = most-recently-active; ties broken by the newer session. */
  focused(): SessionState | undefined {
    let best: SessionState | undefined;
    for (const s of this.sessions.values()) {
      if (
        !best ||
        s.lastActivityAt > best.lastActivityAt ||
        (s.lastActivityAt === best.lastActivityAt && s.sessionStartedAt > best.sessionStartedAt)
      ) {
        best = s;
      }
    }
    return best;
  }

  /** Number of live sessions = the "N terminals" figure. */
  liveCount(): number {
    return this.sessions.size;
  }

  activeCount(): number {
    let n = 0;
    for (const s of this.sessions.values()) if (s.status === "active") n++;
    return n;
  }
}
