/**
 * Command-hook reporter. Claude Code runs this with the hook JSON on stdin; it forwards that JSON
 * to the local daemon over HTTP and exits. Deliberately tiny (node built-ins only) for fast cold
 * start, and it ALWAYS exits 0 — a down/slow daemon must never block or fail a Claude Code turn.
 *
 * Usage (wired by `ccdp install`): node reporter.js --port <P> [--token <T>] --tag ccdp
 */
import { request } from "node:http";
import process from "node:process";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
    const t = setTimeout(() => resolve(data), 1000);
    t.unref?.();
  });
}

function postHook(port: number, token: string | undefined, body: string): Promise<void> {
  return new Promise((resolve) => {
    const headers: Record<string, string | number> = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
    };
    if (token) headers["x-ccdp-token"] = token;
    const req = request(
      { host: "127.0.0.1", port, path: "/hook", method: "POST", headers, timeout: 1500 },
      (res) => {
        res.resume();
        res.on("end", resolve);
        res.on("error", () => resolve());
      },
    );
    req.on("error", () => resolve()); // daemon down → silently succeed
    req.on("timeout", () => {
      req.destroy();
      resolve();
    });
    req.end(body);
  });
}

async function main(): Promise<void> {
  const port = Number(arg("port") ?? "47800") || 47800;
  const token = arg("token");
  const body = await readStdin();
  if (body.trim().length > 0) await postHook(port, token, body);
  process.exit(0);
}

void main().catch(() => process.exit(0));
