#!/usr/bin/env node
import { createRequire as __ccdpCreateRequire } from 'node:module';
const require = __ccdpCreateRequire(import.meta.url);

// src/hooks/reporter.ts
import { request } from "http";
import process from "process";
function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : void 0;
}
function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => data += c);
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
    const t = setTimeout(() => resolve(data), 1e3);
    t.unref?.();
  });
}
function postHook(port, token, body) {
  return new Promise((resolve) => {
    const headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body)
    };
    if (token) headers["x-ccdp-token"] = token;
    const req = request(
      { host: "127.0.0.1", port, path: "/hook", method: "POST", headers, timeout: 1500 },
      (res) => {
        res.resume();
        res.on("end", resolve);
        res.on("error", () => resolve());
      }
    );
    req.on("error", () => resolve());
    req.on("timeout", () => {
      req.destroy();
      resolve();
    });
    req.end(body);
  });
}
async function main() {
  const port = Number(arg("port") ?? "47800") || 47800;
  const token = arg("token");
  const body = await readStdin();
  if (body.trim().length > 0) await postHook(port, token, body);
  process.exit(0);
}
void main().catch(() => process.exit(0));
