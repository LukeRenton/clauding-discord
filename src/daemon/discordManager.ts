import { Client } from "@xhayper/discord-rpc";
import { logger } from "../shared/logger.js";
import type { ComposedActivity } from "../shared/types.js";

const MAX_BACKOFF_MS = 30_000;

/**
 * Owns the single Discord IPC connection. Reconnects with backoff when Discord is closed, and
 * always restores the latest desired presence on reconnect. Never throws to callers — a missing
 * Discord client is a normal, transient state.
 */
export class DiscordManager {
  private client: Client | undefined;
  private connected = false;
  private destroyed = false;
  private backoffMs = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private pending: ComposedActivity | null = null;
  private hasPending = false;

  constructor(private readonly clientId: string) {}

  get isConnected(): boolean {
    return this.connected;
  }

  start(): void {
    this.destroyed = false;
    this.connect();
  }

  private connect(): void {
    if (this.destroyed) return;
    const client = new Client({ clientId: this.clientId });
    this.client = client;

    client.on("ready", () => {
      this.connected = true;
      this.backoffMs = 1000;
      logger.info("Discord connected");
      if (this.hasPending) void this.apply(this.pending);
    });

    client.on("disconnected", () => {
      this.connected = false;
      logger.warn("Discord disconnected; will retry");
      this.scheduleReconnect();
    });

    // login() with no scopes == connect(); rejects if Discord isn't running.
    client.login().catch((err: unknown) => {
      this.connected = false;
      logger.warn(`Discord connect failed: ${errMsg(err)}`);
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer) return;
    const jitter = Math.floor(Math.random() * 500);
    const delay = Math.min(this.backoffMs, MAX_BACKOFF_MS) + jitter;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
      this.cleanupClient();
      this.connect();
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private cleanupClient(): void {
    if (this.client) {
      void this.client.destroy().catch(() => {});
      this.client = undefined;
    }
  }

  /** Set (or clear, if null) the presence. Stored as pending and applied when connected. */
  setActivity(activity: ComposedActivity | null): void {
    this.pending = activity;
    this.hasPending = true;
    if (this.connected) void this.apply(activity);
  }

  private async apply(activity: ComposedActivity | null): Promise<void> {
    const user = this.client?.user;
    if (!user) return;
    try {
      if (activity === null) await user.clearActivity();
      else await user.setActivity(activity);
    } catch (err) {
      // Usually a dropped pipe — let the disconnected handler drive reconnection.
      logger.warn(`Failed to update presence: ${errMsg(err)}`);
    }
  }

  async destroy(): Promise<void> {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    try {
      await this.client?.user?.clearActivity();
    } catch {
      /* ignore */
    }
    this.cleanupClient();
  }
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
