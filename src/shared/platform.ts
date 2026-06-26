import envPaths from "env-paths";
import { spawn } from "node:child_process";
import { join } from "node:path";
import process from "node:process";

const paths = envPaths("cc-discord-presence", { suffix: "" });

/** Base directory for config + runtime files (config.json, daemon.log, daemon.lock). */
export function configDir(): string {
  return paths.config;
}

/** Path to config.json. Overridable via CCDP_CONFIG for testing / alternate profiles. */
export function configFilePath(): string {
  return process.env.CCDP_CONFIG ?? join(paths.config, "config.json");
}

export function logFilePath(): string {
  return join(paths.config, "daemon.log");
}

export function lockFilePath(): string {
  return join(paths.config, "daemon.lock");
}

/**
 * Re-launch this same program detached with the given args (used to autostart the daemon).
 * Detaches fully so the spawning process (a Claude Code hook) can exit immediately without
 * keeping the daemon as a child that dies with it.
 */
export function spawnDetachedSelf(args: string[]): void {
  // process.argv[1] is the cli entry (dist/cli.js in prod, the tsx-loaded source in dev).
  const entry = process.argv[1];
  if (!entry) return;
  const child = spawn(process.execPath, [entry, ...args], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
}
