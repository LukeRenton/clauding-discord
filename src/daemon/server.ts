import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import process from "node:process";
import { logger } from "../shared/logger.js";
import { HEALTH_SIGNATURE } from "../shared/types.js";

const MAX_BODY_BYTES = 1_000_000;

export interface ServerDeps {
  port: number;
  version: string;
  token?: string;
  debug?: boolean;
  /** Called (async, after ACK) with the parsed hook body. */
  onHook: (raw: unknown) => void;
  onShutdown?: () => void;
  /** Snapshot for the `status` command. */
  getStatus?: () => unknown;
}

export interface RunningServer {
  close: () => Promise<void>;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json" });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function authorized(req: IncomingMessage, token: string): boolean {
  const header = req.headers["x-ccdp-token"];
  if (typeof header === "string" && header === token) return true;
  const auth = req.headers["authorization"];
  if (typeof auth === "string" && auth === `Bearer ${token}`) return true;
  return false;
}

async function handle(req: IncomingMessage, res: ServerResponse, deps: ServerDeps): Promise<void> {
  if (req.method === "GET" && req.url === "/health") {
    sendJson(res, 200, { signature: HEALTH_SIGNATURE, version: deps.version, pid: process.pid });
    return;
  }

  if (req.method === "GET" && req.url === "/status") {
    sendJson(res, 200, deps.getStatus?.() ?? {});
    return;
  }

  if (req.method === "POST" && req.url === "/hook") {
    let body: string;
    try {
      body = await readBody(req);
    } catch {
      sendJson(res, 413, { error: "body too large" });
      return;
    }
    if (deps.token && !authorized(req, deps.token)) {
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }
    // ACK immediately so the Claude Code hook never blocks on us.
    sendJson(res, 200, { continue: true });

    if (deps.debug) {
      logger.debug("RAW HOOK HEADERS", { "content-type": req.headers["content-type"], "user-agent": req.headers["user-agent"] });
      logger.debug("RAW HOOK BODY", body);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      logger.warn("Hook body was not valid JSON; ignoring");
      return;
    }
    setImmediate(() => {
      try {
        deps.onHook(parsed);
      } catch (err) {
        logger.error(`onHook failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/shutdown") {
    if (deps.token && !authorized(req, deps.token)) {
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }
    sendJson(res, 200, { ok: true });
    setImmediate(() => deps.onShutdown?.());
    return;
  }

  sendJson(res, 404, { error: "not found" });
}

/**
 * Start the local hook server bound to 127.0.0.1. Rejects with an EADDRINUSE-bearing error if the
 * port is taken (the caller treats that as "another daemon already owns this port").
 */
export function startServer(deps: ServerDeps): Promise<RunningServer> {
  return new Promise((resolve, reject) => {
    const server: Server = createServer((req, res) => {
      handle(req, res, deps).catch((err) => {
        logger.error(`request handler error: ${err instanceof Error ? err.message : String(err)}`);
        try {
          sendJson(res, 500, { error: "internal" });
        } catch {
          /* response may already be sent */
        }
      });
    });

    const onError = (err: NodeJS.ErrnoException) => reject(err);
    server.once("error", onError);
    server.listen(deps.port, "127.0.0.1", () => {
      server.off("error", onError);
      server.on("error", (err) => logger.error(`server error: ${err.message}`));
      resolve({
        close: () =>
          new Promise<void>((res2) => {
            server.close(() => res2());
          }),
      });
    });
  });
}
