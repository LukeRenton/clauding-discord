import { get, request } from "node:http";
import process from "node:process";
import { loadConfig, updateConfigFile } from "./shared/config.js";
import { configFilePath, spawnDetachedSelf } from "./shared/platform.js";
import { HEALTH_SIGNATURE } from "./shared/types.js";
import { VERSION } from "./shared/version.js";
import { runDaemon } from "./daemon/index.js";
import { installHooks, uninstallHooks } from "./hooks/install.js";

const argv = process.argv.slice(2);
const [cmd, ...rest] = argv;

function flag(name: string): string | undefined {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
}
function has(name: string): boolean {
  return rest.includes(`--${name}`);
}

function fetchJson(port: number, path: string): Promise<unknown | undefined> {
  return new Promise((resolve) => {
    const req = get({ host: "127.0.0.1", port, path, timeout: 1000 }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(undefined);
        }
      });
    });
    req.on("error", () => resolve(undefined));
    req.on("timeout", () => {
      req.destroy();
      resolve(undefined);
    });
  });
}

async function doAutostart(): Promise<void> {
  const port = Number(flag("port")) || (await loadConfig()).port;
  const health = (await fetchJson(port, "/health")) as { signature?: string } | undefined;
  if (!health || health.signature !== HEALTH_SIGNATURE) {
    spawnDetachedSelf(["daemon"]);
  }
  process.exit(0);
}

function postHook(port: number, token: string | undefined, body: unknown): Promise<void> {
  const data = JSON.stringify(body);
  return new Promise((resolve) => {
    const headers: Record<string, string | number> = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(data),
    };
    if (token) headers["x-ccdp-token"] = token;
    const req = request({ host: "127.0.0.1", port, path: "/hook", method: "POST", headers, timeout: 1500 }, (res) => {
      res.resume();
      res.on("end", () => resolve());
    });
    req.on("error", () => resolve());
    req.on("timeout", () => {
      req.destroy();
      resolve();
    });
    req.end(data);
  });
}

async function doTest(): Promise<void> {
  const config = await loadConfig();
  const health = await fetchJson(config.port, "/health");
  if (!health) {
    console.log(`No daemon on 127.0.0.1:${config.port}. Start it first: ccdp daemon`);
    return;
  }
  const sid = "TEST-PRESENCE";
  await postHook(config.port, config.token, {
    hook_event_name: "PreToolUse",
    session_id: sid,
    cwd: process.cwd(),
    tool_name: "Edit",
    tool_input: { file_path: "hello-from-ccdp.ts" },
  });
  console.log("Set a TEST presence. Now check Discord — you should see 'Playing <your app name>'.");
  console.log("  • Look at your OWN profile card (click your name/avatar, bottom-left).");
  console.log("  • If nothing shows: Discord → Settings → Activity Privacy →");
  console.log("    'Display current activity as a status message' must be ON.");
  console.log("Clearing in 25s…");
  await new Promise((r) => setTimeout(r, 25_000));
  await postHook(config.port, config.token, { hook_event_name: "SessionEnd", session_id: sid });
  console.log("Test presence cleared.");
}

async function doStatus(): Promise<void> {
  const config = await loadConfig();
  const health = (await fetchJson(config.port, "/health")) as
    | { pid?: number; version?: string }
    | undefined;
  if (!health) {
    console.log(`daemon: not running (no response on 127.0.0.1:${config.port})`);
    return;
  }
  console.log(`daemon:  running — pid ${health.pid}, v${health.version}, port ${config.port}`);

  const st = (await fetchJson(config.port, "/status")) as
    | {
        discordConnected?: boolean;
        clientIdConfigured?: boolean;
        liveCount?: number;
        activeCount?: number;
        presence?: { details?: string; state?: string } | null;
      }
    | undefined;
  if (!st) return;
  console.log(
    `discord: ${st.clientIdConfigured ? (st.discordConnected ? "connected" : "not connected") : "no clientId set"}`,
  );
  console.log(`terminals: ${st.liveCount ?? 0} live (${st.activeCount ?? 0} active)`);
  if (st.presence) {
    console.log(`presence:  ${st.presence.details ?? ""}${st.presence.state ? ` — ${st.presence.state}` : ""}`);
  } else {
    console.log("presence:  (cleared)");
  }
}

async function doConfig(): Promise<void> {
  const sub = rest[0];
  if (sub === "path") {
    console.log(configFilePath());
    return;
  }
  if (sub === "set") {
    const key = rest[1];
    const value = rest[2];
    if (!key || value === undefined) {
      console.error("usage: ccdp config set <key> <value>");
      process.exit(1);
    }
    let coerced: unknown = value;
    if (key === "port") coerced = Number(value);
    else if (key === "autostart") coerced = value !== "false" && value !== "0";
    const path = await updateConfigFile({ [key]: coerced });
    console.log(`set ${key} = ${String(coerced)} in ${path}`);
    return;
  }
  // default: show effective config + path
  const config = await loadConfig();
  console.log(`config file: ${configFilePath()}`);
  console.log(JSON.stringify(config, null, 2));
}

async function doInstall(): Promise<void> {
  const config = await loadConfig();
  const port = Number(flag("port")) || config.port;
  const token = flag("token") ?? config.token;

  // Persist any overrides so the daemon and the hooks agree on port/token.
  const patch: Record<string, unknown> = {};
  if (flag("port")) patch.port = port;
  if (flag("token")) patch.token = token;
  if (Object.keys(patch).length > 0) await updateConfigFile(patch);

  const { path, events } = await installHooks({ port, token });
  console.log(`Installed ccdp hooks into ${path}`);
  console.log(`Events: ${events.join(", ")}`);
  console.log(`Reporting to 127.0.0.1:${port}${token ? " (token auth on)" : ""}`);
  console.log("Restart any running Claude Code sessions so they pick up the new hooks.");
}

async function doUninstall(): Promise<void> {
  const { path, removed } = await uninstallHooks();
  console.log(removed ? `Removed ccdp hooks from ${path}` : `No ccdp hooks found in ${path}`);
}

function printHelp(): void {
  console.log(`ccdp v${VERSION} — Discord Rich Presence for Claude Code

Usage: ccdp <command> [options]

Commands:
  daemon [--debug]        Run the presence daemon in the foreground
  probe                   Run the daemon with verbose raw-hook logging (de-risk / debug)
  install [--port N] [--token T]
                          Install global Claude Code hooks (~/.claude/settings.json)
  uninstall               Remove the hooks we installed
  status                  Show daemon + presence status
  test                    Push a test presence for 25s to verify it shows in Discord
  config [path|set k v]   Show or edit config (config.json)
  version                 Print version

Setup: create a Discord application, put its Client ID into config:
  ccdp config set clientId <APPLICATION_ID>
  ccdp install && ccdp daemon`);
}

async function main(): Promise<void> {
  switch (cmd) {
    case "daemon":
      await runDaemon({ debug: has("debug"), foreground: true });
      break;
    case "probe":
      await runDaemon({ debug: true, foreground: true });
      break;
    case "install":
      await doInstall();
      break;
    case "uninstall":
      await doUninstall();
      break;
    case "status":
      await doStatus();
      break;
    case "test":
      await doTest();
      break;
    case "config":
      await doConfig();
      break;
    case "_autostart":
      await doAutostart();
      break;
    case "version":
    case "--version":
    case "-v":
      console.log(VERSION);
      break;
    case undefined:
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    default:
      console.error(`Unknown command: ${cmd}\n`);
      printHelp();
      process.exit(1);
  }
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
