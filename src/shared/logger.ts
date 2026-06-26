import { createWriteStream, mkdirSync, type WriteStream } from "node:fs";
import process from "node:process";
import { configDir, logFilePath } from "./platform.js";

type Level = "debug" | "info" | "warn" | "error";

const LEVELS: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

let stream: WriteStream | undefined;
let minLevel: Level = "info";
let echoToStderr = false;

function ensureStream(): WriteStream | undefined {
  if (stream) return stream;
  try {
    mkdirSync(configDir(), { recursive: true });
    stream = createWriteStream(logFilePath(), { flags: "a" });
  } catch {
    // If the log file can't be opened, fall back to stderr-only; never crash the daemon over logging.
    echoToStderr = true;
  }
  return stream;
}

/** Configure logging. `debug` enables verbose + raw-payload logging; `foreground` echoes to stderr. */
export function configureLogger(opts: { debug?: boolean; foreground?: boolean }): void {
  if (opts.debug) minLevel = "debug";
  if (opts.foreground) echoToStderr = true;
}

function write(level: Level, msg: string, extra?: unknown): void {
  if (LEVELS[level] < LEVELS[minLevel]) return;
  const line =
    `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${msg}` +
    (extra !== undefined ? ` ${safeJson(extra)}` : "") +
    "\n";
  const s = ensureStream();
  s?.write(line);
  if (echoToStderr || !s) process.stderr.write(line);
}

function safeJson(v: unknown): string {
  try {
    return typeof v === "string" ? v : JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export const logger = {
  debug: (msg: string, extra?: unknown) => write("debug", msg, extra),
  info: (msg: string, extra?: unknown) => write("info", msg, extra),
  warn: (msg: string, extra?: unknown) => write("warn", msg, extra),
  error: (msg: string, extra?: unknown) => write("error", msg, extra),
};
