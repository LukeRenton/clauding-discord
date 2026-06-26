import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import process from "node:process";
import { configDir, lockFilePath } from "../shared/platform.js";

export interface LockInfo {
  pid: number;
  port: number;
}

/**
 * Informational lockfile recording the running daemon's pid + port. The authoritative
 * single-instance guarantee comes from binding the TCP port (a second daemon's listen() fails with
 * EADDRINUSE); this file just lets `status`/autostart report who's running.
 */
export function writeLockfile(port: number): void {
  try {
    mkdirSync(configDir(), { recursive: true });
    const info: LockInfo = { pid: process.pid, port };
    writeFileSync(lockFilePath(), JSON.stringify(info), "utf8");
  } catch {
    /* best-effort */
  }
}

export function readLockfile(): LockInfo | undefined {
  try {
    const raw = readFileSync(lockFilePath(), "utf8");
    const info = JSON.parse(raw) as LockInfo;
    if (typeof info.pid === "number" && typeof info.port === "number") return info;
  } catch {
    /* missing or corrupt */
  }
  return undefined;
}

export function removeLockfile(): void {
  try {
    unlinkSync(lockFilePath());
  } catch {
    /* best-effort */
  }
}
