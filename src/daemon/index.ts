import process from "node:process";
import { loadConfig } from "../shared/config.js";
import { normalizeHookPayload } from "../shared/hookPayload.js";
import { configureLogger, logger } from "../shared/logger.js";
import { VERSION } from "../shared/version.js";
import { composePresence } from "./presenceComposer.js";
import { DiscordManager } from "./discordManager.js";
import { handleHookEvent } from "./eventHandlers.js";
import { resolveProject } from "./projectResolver.js";
import { startServer, type RunningServer } from "./server.js";
import { SessionRegistry } from "./sessionRegistry.js";
import { PresenceThrottle } from "./throttle.js";
import { removeLockfile, writeLockfile } from "./singleInstance.js";

export interface DaemonOptions {
  debug?: boolean;
  foreground?: boolean;
}

export async function runDaemon(opts: DaemonOptions = {}): Promise<void> {
  const config = await loadConfig();
  configureLogger({ debug: opts.debug, foreground: opts.foreground });

  if (!config.clientId) {
    logger.warn("No clientId configured — Discord won't connect. Set it in config.json (see `ccdp config`).");
  }

  const registry = new SessionRegistry(config.staleSessionMs);
  const discord = new DiscordManager(config.clientId);
  const throttle = new PresenceThrottle(config.minUpdateIntervalMs, (a) => discord.setActivity(a));

  function recompute(): void {
    const now = Date.now();
    registry.prune(now);
    throttle.set(
      composePresence({
        focused: registry.focused(),
        liveCount: registry.liveCount(),
        activeCount: registry.activeCount(),
        config,
      }),
    );
  }

  function onHook(raw: unknown): void {
    const payload = normalizeHookPayload(raw);
    if (!payload) return;
    logger.debug(`hook ${payload.hookEventName}`, { session: payload.sessionId, tool: payload.toolName });

    const result = handleHookEvent(registry, payload, Date.now());

    if (result.cwdChanged) {
      const { sessionId, cwd } = result.cwdChanged;
      void resolveProject(cwd)
        .then((info) => {
          const s = registry.get(sessionId);
          if (s && s.cwd === cwd) {
            s.projectName = info.projectName;
            s.gitBranch = info.gitBranch;
            recompute();
          }
        })
        .catch(() => {});
    }

    if (result.dirty) recompute();
  }

  if (config.clientId) discord.start();

  function getStatus(): unknown {
    const focused = registry.focused();
    return {
      discordConnected: discord.isConnected,
      clientIdConfigured: Boolean(config.clientId),
      liveCount: registry.liveCount(),
      activeCount: registry.activeCount(),
      focused: focused
        ? { projectName: focused.projectName, status: focused.status, action: focused.currentAction }
        : null,
      presence: composePresence({
        focused,
        liveCount: registry.liveCount(),
        activeCount: registry.activeCount(),
        config,
      }),
      sessions: registry.all().map((s) => ({
        sessionId: s.sessionId,
        projectName: s.projectName,
        status: s.status,
        lastEventName: s.lastEventName,
      })),
    };
  }

  let server: RunningServer;
  try {
    server = await startServer({
      port: config.port,
      version: VERSION,
      token: config.token,
      debug: opts.debug,
      onHook,
      onShutdown: () => void shutdown("shutdown request"),
      getStatus,
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EADDRINUSE") {
      logger.info(`Port ${config.port} already in use — another daemon is running. Exiting.`);
      process.exit(0);
    }
    throw err;
  }

  writeLockfile(config.port);
  logger.info(`ccdp daemon v${VERSION} listening on 127.0.0.1:${config.port}`, { pid: process.pid });

  // Periodic prune so stale/killed sessions drop out even with no incoming events.
  const pruneTimer = setInterval(recompute, 60_000);
  pruneTimer.unref?.();

  let shuttingDown = false;
  async function shutdown(reason: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Shutting down (${reason})`);
    clearInterval(pruneTimer);
    throttle.stop();
    await server?.close();
    await discord.destroy();
    removeLockfile();
    process.exit(0);
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}
