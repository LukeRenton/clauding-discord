import type { ComposedActivity } from "../shared/types.js";

type Sender = (activity: ComposedActivity | null) => void;

function activityEqual(a: ComposedActivity | null, b: ComposedActivity | null): boolean {
  // ComposedActivity is built deterministically in the composer, so key order is stable.
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Trailing-edge, coalescing rate limiter for presence updates. Discord drops presence if updated
 * faster than ~once/15s; this always converges on the latest desired state without spamming.
 */
export class PresenceThrottle {
  private desired: ComposedActivity | null = null;
  private hasDesired = false;
  private lastSent: ComposedActivity | null | undefined = undefined;
  private lastSendAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly minIntervalMs: number,
    private readonly send: Sender,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Request the presence become `activity` (null = clear). Coalesces and rate-limits sends. */
  set(activity: ComposedActivity | null): void {
    this.desired = activity;
    this.hasDesired = true;
    this.schedule();
  }

  private schedule(): void {
    if (this.timer) return; // a flush is pending; it will read the latest `desired`
    const elapsed = this.now() - this.lastSendAt;
    if (elapsed >= this.minIntervalMs) {
      this.flush();
    } else {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.flush();
      }, this.minIntervalMs - elapsed);
      this.timer.unref?.();
    }
  }

  private flush(): void {
    if (!this.hasDesired) return;
    if (this.lastSent !== undefined && activityEqual(this.lastSent, this.desired)) return;
    this.lastSent = this.desired;
    this.lastSendAt = this.now();
    this.send(this.desired);
  }

  /** Forget the last-sent value so the next set() always sends (e.g. after a Discord reconnect). */
  invalidate(): void {
    this.lastSent = undefined;
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}
