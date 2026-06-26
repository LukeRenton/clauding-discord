#!/usr/bin/env node

// src/cli.ts
import { get, request } from "http";
import process7 from "process";

// src/shared/config.ts
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import process2 from "process";
import { z } from "zod";

// src/shared/platform.ts
import envPaths from "env-paths";
import { spawn } from "child_process";
import { join } from "path";
import process from "process";
var paths = envPaths("cc-discord-presence", { suffix: "" });
function configDir() {
  return paths.config;
}
function configFilePath() {
  return process.env.CCDP_CONFIG ?? join(paths.config, "config.json");
}
function logFilePath() {
  return join(paths.config, "daemon.log");
}
function lockFilePath() {
  return join(paths.config, "daemon.lock");
}
function spawnDetachedSelf(args) {
  const entry = process.argv[1];
  if (!entry) return;
  const child = spawn(process.execPath, [entry, ...args], {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();
}

// src/shared/config.ts
var DEFAULT_ICONS = {
  edit: "",
  read: "",
  git: "",
  test: "",
  build: "",
  package: "",
  terminal: "",
  search: "",
  web: "",
  robot: "",
  list: "",
  plug: "",
  wait: "",
  idle: "",
  think: "",
  claude: ""
};
var DEFAULT_CLIENT_ID = "1519995203946152007";
var DEFAULT_CONFIG = {
  clientId: DEFAULT_CLIENT_ID,
  port: 47800,
  privacy: "full",
  verbStyle: "spinner",
  idleBehavior: "show",
  idleClearMs: 6e4,
  staleSessionMs: 20 * 60 * 1e3,
  minUpdateIntervalMs: 15e3,
  timer: "session",
  autostart: true,
  // On by default: the shipped default app (Clauding) has a "claude" art asset uploaded, so users
  // get the logo out of the box. If you point clientId at your own app, upload an asset keyed
  // "claude" (or set assets.large) or set showImages=false.
  showImages: true,
  assets: { large: "claude", icons: { ...DEFAULT_ICONS } }
};
var ButtonSchema = z.object({ label: z.string().min(1), url: z.string().url() });
var ConfigSchema = z.object({
  clientId: z.string().default(DEFAULT_CLIENT_ID),
  port: z.number().int().min(1).max(65535).default(47800),
  token: z.string().min(1).optional(),
  privacy: z.enum(["full", "project", "generic"]).default("full"),
  verbStyle: z.enum(["spinner", "literal"]).default("spinner"),
  idleBehavior: z.enum(["show", "clear"]).default("show"),
  idleClearMs: z.number().int().nonnegative().default(6e4),
  staleSessionMs: z.number().int().positive().default(20 * 60 * 1e3),
  // Discord blanks presence if hammered; floor of 4s, and never need faster than that.
  minUpdateIntervalMs: z.number().int().min(4e3).max(6e4).default(15e3),
  timer: z.enum(["session", "off"]).default("session"),
  autostart: z.boolean().default(true),
  showImages: z.boolean().default(true),
  assets: z.object({ large: z.string().default("claude"), icons: z.record(z.string()).default({}) }).default({ large: "claude", icons: {} }),
  buttons: z.array(ButtonSchema).optional()
});
function envOverrides() {
  const o = {};
  const e = process2.env;
  if (e.CCDP_CLIENT_ID) o.clientId = e.CCDP_CLIENT_ID;
  if (e.CCDP_PORT) o.port = Number(e.CCDP_PORT);
  if (e.CCDP_TOKEN) o.token = e.CCDP_TOKEN;
  if (e.CCDP_PRIVACY) o.privacy = e.CCDP_PRIVACY;
  if (e.CCDP_VERB_STYLE) o.verbStyle = e.CCDP_VERB_STYLE;
  if (e.CCDP_IDLE_BEHAVIOR) o.idleBehavior = e.CCDP_IDLE_BEHAVIOR;
  if (e.CCDP_AUTOSTART) o.autostart = e.CCDP_AUTOSTART !== "false" && e.CCDP_AUTOSTART !== "0";
  return o;
}
async function loadConfig() {
  let fileObj = {};
  try {
    const raw = await readFile(configFilePath(), "utf8");
    fileObj = JSON.parse(raw);
  } catch (err) {
    if (err.code !== "ENOENT") {
      throw new Error(`Failed to read config at ${configFilePath()}: ${err.message}`);
    }
  }
  const merged = { ...fileObj, ...envOverrides() };
  const parsed = ConfigSchema.parse(merged);
  return {
    ...parsed,
    token: parsed.token,
    buttons: parsed.buttons,
    assets: {
      large: parsed.assets.large,
      icons: { ...DEFAULT_ICONS, ...parsed.assets.icons }
    }
  };
}
async function updateConfigFile(patch) {
  let current = {};
  try {
    current = JSON.parse(await readFile(configFilePath(), "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  const merged = { ...current, ...patch };
  await mkdir(configDir(), { recursive: true });
  const tmp = `${configFilePath()}.tmp`;
  await writeFile(tmp, JSON.stringify(merged, null, 2), "utf8");
  await rename(tmp, configFilePath());
  return configFilePath();
}

// src/shared/types.ts
var HEALTH_SIGNATURE = "cc-discord-presence";

// src/shared/version.ts
var VERSION = "0.1.0";

// src/daemon/index.ts
import process6 from "process";

// src/shared/hookPayload.ts
import { z as z2 } from "zod";
var RawSchema = z2.object({
  hook_event_name: z2.string().optional(),
  hookEventName: z2.string().optional(),
  session_id: z2.string().optional(),
  sessionId: z2.string().optional(),
  cwd: z2.string().optional(),
  tool_name: z2.string().optional(),
  toolName: z2.string().optional(),
  tool_input: z2.record(z2.unknown()).optional(),
  toolInput: z2.record(z2.unknown()).optional(),
  prompt: z2.string().optional(),
  source: z2.string().optional(),
  agent_type: z2.string().optional(),
  end_reason: z2.string().optional(),
  new_cwd: z2.string().optional(),
  notification_type: z2.string().optional()
}).passthrough();
function normalizeHookPayload(raw) {
  const parsed = RawSchema.safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data;
  const hookEventName = d.hook_event_name ?? d.hookEventName;
  if (!hookEventName) return null;
  return {
    hookEventName,
    sessionId: d.session_id ?? d.sessionId,
    cwd: d.cwd,
    toolName: d.tool_name ?? d.toolName,
    toolInput: d.tool_input ?? d.toolInput,
    prompt: d.prompt,
    source: d.source,
    agentType: d.agent_type,
    endReason: d.end_reason,
    newCwd: d.new_cwd,
    notificationType: d.notification_type
  };
}

// src/shared/logger.ts
import { createWriteStream, mkdirSync } from "fs";
import process3 from "process";
var LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
var stream;
var minLevel = "info";
var echoToStderr = false;
function ensureStream() {
  if (stream) return stream;
  try {
    mkdirSync(configDir(), { recursive: true });
    stream = createWriteStream(logFilePath(), { flags: "a" });
  } catch {
    echoToStderr = true;
  }
  return stream;
}
function configureLogger(opts) {
  if (opts.debug) minLevel = "debug";
  if (opts.foreground) echoToStderr = true;
}
function write(level, msg, extra) {
  if (LEVELS[level] < LEVELS[minLevel]) return;
  const line = `${(/* @__PURE__ */ new Date()).toISOString()} ${level.toUpperCase().padEnd(5)} ${msg}` + (extra !== void 0 ? ` ${safeJson(extra)}` : "") + "\n";
  const s = ensureStream();
  s?.write(line);
  if (echoToStderr || !s) process3.stderr.write(line);
}
function safeJson(v) {
  try {
    return typeof v === "string" ? v : JSON.stringify(v);
  } catch {
    return String(v);
  }
}
var logger = {
  debug: (msg, extra) => write("debug", msg, extra),
  info: (msg, extra) => write("info", msg, extra),
  warn: (msg, extra) => write("warn", msg, extra),
  error: (msg, extra) => write("error", msg, extra)
};

// src/daemon/presenceComposer.ts
var MAX_FIELD = 128;
function clamp(s) {
  return s.length > MAX_FIELD ? s.slice(0, MAX_FIELD - 1) + "\u2026" : s;
}
function redactTarget(action, privacy) {
  if (privacy === "generic" || !action.target) return void 0;
  if (privacy === "project" && (action.kind === "edit" || action.kind === "read")) return "a file";
  return action.target;
}
function activeDetails(focused, config) {
  const action = focused.currentAction;
  if (config.privacy === "generic") return "Working in Claude Code";
  if (!action) return config.verbStyle === "literal" ? "Working\u2026" : `${focused.spinnerWord}\u2026`;
  if (action.kind === "wait") return "Waiting for input";
  if (action.kind === "think") {
    return config.verbStyle === "literal" ? "Thinking\u2026" : `${focused.spinnerWord}\u2026`;
  }
  const verb = config.verbStyle === "literal" ? action.literalVerb : focused.spinnerWord;
  const target = redactTarget(action, config.privacy);
  return target ? `${verb} ${target}` : `${verb}\u2026`;
}
function composePresence(input) {
  const { focused, liveCount, activeCount, config } = input;
  if (!focused || liveCount === 0) return null;
  const isIdle = focused.status === "idle";
  const allIdle = activeCount === 0;
  if (isIdle && config.idleBehavior === "clear" && allIdle) return null;
  const project = config.privacy === "generic" ? void 0 : focused.projectName || void 0;
  const countSuffix = liveCount > 1 ? `${liveCount} terminals` : void 0;
  let details;
  let state;
  if (isIdle) {
    details = config.privacy === "generic" ? "Idle" : project ? `Idle in ${project}` : "Idle";
    state = countSuffix;
  } else {
    details = activeDetails(focused, config);
    state = project ? countSuffix ? `in ${project} \xB7 ${countSuffix}` : `in ${project}` : countSuffix;
  }
  const kind = isIdle ? "idle" : focused.currentAction?.kind ?? "claude";
  const smallImageText = config.privacy === "generic" ? "Claude Code" : isIdle ? "Idle" : focused.currentAction?.literalVerb ?? "Working";
  let largeImageText = "Claude Code";
  if (config.privacy !== "generic" && focused.projectName) {
    largeImageText = focused.gitBranch ? `${focused.projectName} \u2022 ${focused.gitBranch}` : focused.projectName;
  }
  const activity = { details: clamp(details) };
  if (config.showImages) {
    if (config.assets.large) {
      activity.largeImageKey = config.assets.large;
      activity.largeImageText = clamp(largeImageText);
    }
    const iconKey = config.assets.icons[kind];
    if (iconKey) {
      activity.smallImageKey = iconKey;
      activity.smallImageText = clamp(smallImageText);
    }
  }
  if (state) activity.state = clamp(state);
  if (config.timer === "session") activity.startTimestamp = focused.sessionStartedAt;
  if (liveCount > 1 && activeCount >= 1) {
    activity.partySize = activeCount;
    activity.partyMax = liveCount;
  }
  if (config.buttons && config.buttons.length > 0) {
    activity.buttons = config.buttons.slice(0, 2);
  }
  return activity;
}

// src/daemon/discordManager.ts
import { Client } from "@xhayper/discord-rpc";
var MAX_BACKOFF_MS = 3e4;
var DiscordManager = class {
  constructor(clientId) {
    this.clientId = clientId;
  }
  clientId;
  client;
  connected = false;
  destroyed = false;
  backoffMs = 1e3;
  reconnectTimer;
  pending = null;
  hasPending = false;
  get isConnected() {
    return this.connected;
  }
  start() {
    this.destroyed = false;
    this.connect();
  }
  connect() {
    if (this.destroyed) return;
    const client = new Client({ clientId: this.clientId });
    this.client = client;
    client.on("ready", () => {
      this.connected = true;
      this.backoffMs = 1e3;
      logger.info("Discord connected");
      if (this.hasPending) void this.apply(this.pending);
    });
    client.on("disconnected", () => {
      this.connected = false;
      logger.warn("Discord disconnected; will retry");
      this.scheduleReconnect();
    });
    client.login().catch((err) => {
      this.connected = false;
      logger.warn(`Discord connect failed: ${errMsg(err)}`);
      this.scheduleReconnect();
    });
  }
  scheduleReconnect() {
    if (this.destroyed || this.reconnectTimer) return;
    const jitter = Math.floor(Math.random() * 500);
    const delay = Math.min(this.backoffMs, MAX_BACKOFF_MS) + jitter;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = void 0;
      this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
      this.cleanupClient();
      this.connect();
    }, delay);
    this.reconnectTimer.unref?.();
  }
  cleanupClient() {
    if (this.client) {
      void this.client.destroy().catch(() => {
      });
      this.client = void 0;
    }
  }
  /** Set (or clear, if null) the presence. Stored as pending and applied when connected. */
  setActivity(activity) {
    this.pending = activity;
    this.hasPending = true;
    if (this.connected) void this.apply(activity);
  }
  async apply(activity) {
    const user = this.client?.user;
    if (!user) return;
    try {
      if (activity === null) await user.clearActivity();
      else await user.setActivity(activity);
    } catch (err) {
      logger.warn(`Failed to update presence: ${errMsg(err)}`);
    }
  }
  async destroy() {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = void 0;
    }
    try {
      await this.client?.user?.clearActivity();
    } catch {
    }
    this.cleanupClient();
  }
};
function errMsg(err) {
  return err instanceof Error ? err.message : String(err);
}

// src/shared/spinnerWords.ts
var SPINNER_WORDS = [
  "Accomplishing",
  "Actioning",
  "Actualizing",
  "Baking",
  "Booping",
  "Brewing",
  "Calculating",
  "Cerebrating",
  "Channelling",
  "Churning",
  "Clauding",
  "Coalescing",
  "Cogitating",
  "Combobulating",
  "Computing",
  "Concocting",
  "Conjuring",
  "Considering",
  "Contemplating",
  "Cooking",
  "Crafting",
  "Creating",
  "Crunching",
  "Deciphering",
  "Deliberating",
  "Determining",
  "Discombobulating",
  "Divining",
  "Doing",
  "Effecting",
  "Elucidating",
  "Enchanting",
  "Envisioning",
  "Finagling",
  "Flibbertigibbeting",
  "Forging",
  "Forming",
  "Frolicking",
  "Generating",
  "Germinating",
  "Hatching",
  "Herding",
  "Honking",
  "Hustling",
  "Ideating",
  "Imagining",
  "Incubating",
  "Inferring",
  "Jiving",
  "Manifesting",
  "Marinating",
  "Meandering",
  "Moseying",
  "Mulling",
  "Mustering",
  "Musing",
  "Noodling",
  "Percolating",
  "Perusing",
  "Philosophising",
  "Pontificating",
  "Pondering",
  "Processing",
  "Puttering",
  "Puzzling",
  "Reticulating",
  "Ruminating",
  "Scheming",
  "Schlepping",
  "Shimmying",
  "Shucking",
  "Simmering",
  "Smooshing",
  "Spelunking",
  "Spinning",
  "Stewing",
  "Sussing",
  "Synthesizing",
  "Thinking",
  "Tinkering",
  "Transmuting",
  "Unfurling",
  "Unravelling",
  "Vibing",
  "Wandering",
  "Whirring",
  "Wibbling",
  "Wizarding",
  "Working",
  "Wrangling"
];
var lastWord;
function pickSpinnerWord() {
  if (SPINNER_WORDS.length === 0) return "Working";
  let word;
  do {
    word = SPINNER_WORDS[Math.floor(Math.random() * SPINNER_WORDS.length)];
  } while (word === lastWord && SPINNER_WORDS.length > 1);
  lastWord = word;
  return word;
}

// src/daemon/activityMapping.ts
function lastPathSegment(p) {
  const norm = p.replace(/[\\/]+$/, "");
  const idx = Math.max(norm.lastIndexOf("/"), norm.lastIndexOf("\\"));
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}
function fileTarget(input) {
  const p = input?.["file_path"] ?? input?.["path"] ?? input?.["notebook_path"];
  if (typeof p === "string" && p.length > 0) return lastPathSegment(p);
  return void 0;
}
function agentTarget(input) {
  const t = input?.["subagent_type"];
  return typeof t === "string" && t.length > 0 ? `the ${t} agent` : "an agent";
}
function gitSubcommand(lc) {
  const m = /\bgit\s+((?:-\S+\s+)*)([a-z][a-z-]*)/.exec(lc);
  return m?.[2];
}
var TEST_RE = /\b(jest|vitest|pytest|mocha|rspec|phpunit)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\b(go|cargo)\s+test\b|\bpython\s+-m\s+pytest\b/;
var BUILD_RE = /\b(tsc|webpack|rollup|esbuild)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?build\b|\b(go|cargo)\s+build\b|\b(make|gradle|mvn)\b|\bvite\s+build\b/;
var INSTALL_RE = /\b(npm|pnpm|yarn|bun)\s+(install|i|add|ci)\b|\bpip3?\s+install\b|\bcargo\s+add\b|\bgo\s+(get|mod)\b|\bbundle\s+install\b/;
function mapBash(input) {
  const cmd2 = typeof input?.["command"] === "string" ? input["command"] : "";
  const lc = cmd2.toLowerCase();
  if (/\bgit\b/.test(lc)) {
    const sub = gitSubcommand(lc);
    return { target: "the repo", kind: "git", literalVerb: sub ? `Running git ${sub}` : "Running git" };
  }
  if (TEST_RE.test(lc)) return { target: "the tests", kind: "test", literalVerb: "Running tests" };
  if (BUILD_RE.test(lc)) return { target: "the project", kind: "build", literalVerb: "Building" };
  if (INSTALL_RE.test(lc)) return { target: "dependencies", kind: "package", literalVerb: "Installing" };
  return { target: "a command", kind: "terminal", literalVerb: "Running a command" };
}
function mapToolToAction(toolName, toolInput) {
  if (!toolName) return { kind: "claude", literalVerb: "Working" };
  if (toolName.startsWith("mcp__")) {
    const server = toolName.split("__")[1] ?? "an MCP server";
    return { target: server, kind: "plug", literalVerb: `Using ${server}` };
  }
  switch (toolName) {
    case "Edit":
    case "MultiEdit":
    case "NotebookEdit":
      return { target: fileTarget(toolInput), kind: "edit", literalVerb: "Editing" };
    case "Write":
      return { target: fileTarget(toolInput), kind: "edit", literalVerb: "Writing" };
    case "Read":
      return { target: fileTarget(toolInput), kind: "read", literalVerb: "Reading" };
    case "Grep":
      return { target: "the codebase", kind: "search", literalVerb: "Searching" };
    case "Glob":
    case "LS":
      return { target: "for files", kind: "search", literalVerb: "Finding files" };
    case "WebFetch":
    case "WebSearch":
      return { target: "the web", kind: "web", literalVerb: "Researching" };
    case "Task":
      return { target: agentTarget(toolInput), kind: "robot", literalVerb: "Running an agent" };
    case "TodoWrite":
      return { target: "the plan", kind: "list", literalVerb: "Planning" };
    case "ExitPlanMode":
      return { target: "the plan", kind: "list", literalVerb: "Reviewing the plan" };
    case "Bash":
      return mapBash(toolInput);
    default:
      return { kind: "claude", literalVerb: "Working" };
  }
}

// src/daemon/eventHandlers.ts
function adoptCwd(s, cwd) {
  if (cwd && !s.cwd) {
    s.cwd = cwd;
    return true;
  }
  return false;
}
function handleHookEvent(reg, payload, now) {
  const { hookEventName, sessionId } = payload;
  if (!sessionId) return { dirty: false };
  switch (hookEventName) {
    case "SessionStart": {
      const s = reg.ensure(sessionId, now);
      s.sessionStartedAt = now;
      s.status = "active";
      s.currentAction = null;
      s.spinnerWord = pickSpinnerWord();
      if (payload.cwd) s.cwd = payload.cwd;
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: payload.cwd ? { sessionId, cwd: payload.cwd } : void 0 };
    }
    case "UserPromptSubmit": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = { kind: "think", literalVerb: "Thinking" };
      s.spinnerWord = pickSpinnerWord();
      const adopted = adoptCwd(s, payload.cwd);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: adopted ? { sessionId, cwd: s.cwd } : void 0 };
    }
    case "PreToolUse": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = mapToolToAction(payload.toolName, payload.toolInput);
      s.spinnerWord = pickSpinnerWord();
      const adopted = adoptCwd(s, payload.cwd);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true, cwdChanged: adopted ? { sessionId, cwd: s.cwd } : void 0 };
    }
    // Tool finished: keep the last action, just refresh liveness/focus. No visible change.
    case "PostToolUse":
    case "PostToolUseFailure": {
      const s = reg.ensure(sessionId, now);
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: false };
    }
    case "Notification": {
      const s = reg.ensure(sessionId, now);
      s.status = "active";
      s.currentAction = { kind: "wait", literalVerb: "Waiting for input" };
      s.spinnerWord = pickSpinnerWord();
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true };
    }
    case "SubagentStart": {
      const s = reg.ensure(sessionId, now);
      s.subagent = { type: payload.agentType ?? "subagent", depth: (s.subagent?.depth ?? 0) + 1 };
      s.lastActivityAt = now;
      return { dirty: false };
    }
    case "SubagentStop": {
      const s = reg.ensure(sessionId, now);
      const depth = Math.max(0, (s.subagent?.depth ?? 1) - 1);
      s.subagent = depth > 0 ? { type: s.subagent?.type ?? "subagent", depth } : void 0;
      s.lastActivityAt = now;
      return { dirty: false };
    }
    case "CwdChanged": {
      const s = reg.ensure(sessionId, now);
      const cwd = payload.newCwd ?? payload.cwd;
      if (cwd) s.cwd = cwd;
      s.lastActivityAt = now;
      return { dirty: true, cwdChanged: cwd ? { sessionId, cwd } : void 0 };
    }
    case "Stop":
    case "StopFailure": {
      const s = reg.ensure(sessionId, now);
      s.status = "idle";
      s.currentAction = null;
      s.lastActivityAt = now;
      s.lastEventName = hookEventName;
      return { dirty: true };
    }
    case "SessionEnd": {
      const removed = reg.remove(sessionId);
      return { dirty: removed };
    }
    default:
      return { dirty: false };
  }
}

// src/daemon/projectResolver.ts
import { execFile } from "child_process";
import { basename, dirname, resolve } from "path";
import { promisify } from "util";
var exec = promisify(execFile);
var cache = /* @__PURE__ */ new Map();
function lastSegment(p) {
  const norm = p.replace(/[\\/]+$/, "");
  return basename(norm) || norm;
}
async function resolveProject(cwd) {
  if (!cwd) return { projectName: "" };
  const cached = cache.get(cwd);
  if (cached) return cached;
  let projectName = lastSegment(cwd);
  let gitBranch;
  try {
    const [{ stdout: commonDirOut }, { stdout: branchOut }] = await Promise.all([
      exec("git", ["-C", cwd, "rev-parse", "--git-common-dir"], { timeout: 2e3, windowsHide: true }),
      exec("git", ["-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 2e3, windowsHide: true })
    ]);
    const common = resolve(cwd, commonDirOut.trim());
    const repoRoot = basename(common) === ".git" ? dirname(common) : common;
    if (repoRoot) projectName = lastSegment(repoRoot);
    const branch = branchOut.trim();
    if (branch && branch !== "HEAD") gitBranch = branch;
  } catch {
  }
  const info = gitBranch ? { projectName, gitBranch } : { projectName };
  cache.set(cwd, info);
  return info;
}

// src/daemon/server.ts
import { createServer } from "http";
import process4 from "process";
var MAX_BODY_BYTES = 1e6;
function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json" });
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve2, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve2(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
function authorized(req, token) {
  const header = req.headers["x-ccdp-token"];
  if (typeof header === "string" && header === token) return true;
  const auth = req.headers["authorization"];
  if (typeof auth === "string" && auth === `Bearer ${token}`) return true;
  return false;
}
async function handle(req, res, deps) {
  if (req.method === "GET" && req.url === "/health") {
    sendJson(res, 200, { signature: HEALTH_SIGNATURE, version: deps.version, pid: process4.pid });
    return;
  }
  if (req.method === "GET" && req.url === "/status") {
    sendJson(res, 200, deps.getStatus?.() ?? {});
    return;
  }
  if (req.method === "POST" && req.url === "/hook") {
    let body;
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
    sendJson(res, 200, { continue: true });
    if (deps.debug) {
      logger.debug("RAW HOOK HEADERS", { "content-type": req.headers["content-type"], "user-agent": req.headers["user-agent"] });
      logger.debug("RAW HOOK BODY", body);
    }
    let parsed;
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
function startServer(deps) {
  return new Promise((resolve2, reject) => {
    const server = createServer((req, res) => {
      handle(req, res, deps).catch((err) => {
        logger.error(`request handler error: ${err instanceof Error ? err.message : String(err)}`);
        try {
          sendJson(res, 500, { error: "internal" });
        } catch {
        }
      });
    });
    const onError = (err) => reject(err);
    server.once("error", onError);
    server.listen(deps.port, "127.0.0.1", () => {
      server.off("error", onError);
      server.on("error", (err) => logger.error(`server error: ${err.message}`));
      resolve2({
        close: () => new Promise((res2) => {
          server.close(() => res2());
        })
      });
    });
  });
}

// src/daemon/sessionRegistry.ts
var SessionRegistry = class {
  constructor(staleSessionMs) {
    this.staleSessionMs = staleSessionMs;
  }
  staleSessionMs;
  sessions = /* @__PURE__ */ new Map();
  get(sessionId) {
    return this.sessions.get(sessionId);
  }
  all() {
    return [...this.sessions.values()];
  }
  /** Get the session, creating a default one if this is the first time we've seen the id. */
  ensure(sessionId, now) {
    let s = this.sessions.get(sessionId);
    if (!s) {
      s = {
        sessionId,
        cwd: "",
        projectName: "",
        status: "active",
        currentAction: null,
        spinnerWord: "Working",
        lastActivityAt: now,
        sessionStartedAt: now,
        lastEventName: ""
      };
      this.sessions.set(sessionId, s);
    }
    return s;
  }
  remove(sessionId) {
    return this.sessions.delete(sessionId);
  }
  /** Drop sessions whose last activity is older than the stale threshold. Returns count removed. */
  prune(now) {
    let removed = 0;
    for (const [id, s] of this.sessions) {
      if (now - s.lastActivityAt > this.staleSessionMs) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }
  /** The focused session = most-recently-active; ties broken by the newer session. */
  focused() {
    let best;
    for (const s of this.sessions.values()) {
      if (!best || s.lastActivityAt > best.lastActivityAt || s.lastActivityAt === best.lastActivityAt && s.sessionStartedAt > best.sessionStartedAt) {
        best = s;
      }
    }
    return best;
  }
  /** Number of live sessions = the "N terminals" figure. */
  liveCount() {
    return this.sessions.size;
  }
  activeCount() {
    let n = 0;
    for (const s of this.sessions.values()) if (s.status === "active") n++;
    return n;
  }
};

// src/daemon/throttle.ts
function activityEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
var PresenceThrottle = class {
  constructor(minIntervalMs, send, now = () => Date.now()) {
    this.minIntervalMs = minIntervalMs;
    this.send = send;
    this.now = now;
  }
  minIntervalMs;
  send;
  now;
  desired = null;
  hasDesired = false;
  lastSent = void 0;
  lastSendAt = 0;
  timer;
  /** Request the presence become `activity` (null = clear). Coalesces and rate-limits sends. */
  set(activity) {
    this.desired = activity;
    this.hasDesired = true;
    this.schedule();
  }
  schedule() {
    if (this.timer) return;
    const elapsed = this.now() - this.lastSendAt;
    if (elapsed >= this.minIntervalMs) {
      this.flush();
    } else {
      this.timer = setTimeout(() => {
        this.timer = void 0;
        this.flush();
      }, this.minIntervalMs - elapsed);
      this.timer.unref?.();
    }
  }
  flush() {
    if (!this.hasDesired) return;
    if (this.lastSent !== void 0 && activityEqual(this.lastSent, this.desired)) return;
    this.lastSent = this.desired;
    this.lastSendAt = this.now();
    this.send(this.desired);
  }
  /** Forget the last-sent value so the next set() always sends (e.g. after a Discord reconnect). */
  invalidate() {
    this.lastSent = void 0;
  }
  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = void 0;
    }
  }
};

// src/daemon/singleInstance.ts
import { mkdirSync as mkdirSync2, readFileSync, writeFileSync, unlinkSync } from "fs";
import process5 from "process";
function writeLockfile(port) {
  try {
    mkdirSync2(configDir(), { recursive: true });
    const info = { pid: process5.pid, port };
    writeFileSync(lockFilePath(), JSON.stringify(info), "utf8");
  } catch {
  }
}
function removeLockfile() {
  try {
    unlinkSync(lockFilePath());
  } catch {
  }
}

// src/daemon/index.ts
async function runDaemon(opts = {}) {
  const config = await loadConfig();
  configureLogger({ debug: opts.debug, foreground: opts.foreground });
  if (!config.clientId) {
    logger.warn("No clientId configured \u2014 Discord won't connect. Set it in config.json (see `ccdp config`).");
  }
  const registry = new SessionRegistry(config.staleSessionMs);
  const discord = new DiscordManager(config.clientId);
  const throttle = new PresenceThrottle(config.minUpdateIntervalMs, (a) => discord.setActivity(a));
  function recompute() {
    const now = Date.now();
    registry.prune(now);
    throttle.set(
      composePresence({
        focused: registry.focused(),
        liveCount: registry.liveCount(),
        activeCount: registry.activeCount(),
        config
      })
    );
  }
  function onHook(raw) {
    const payload = normalizeHookPayload(raw);
    if (!payload) return;
    logger.debug(`hook ${payload.hookEventName}`, { session: payload.sessionId, tool: payload.toolName });
    const result = handleHookEvent(registry, payload, Date.now());
    if (result.cwdChanged) {
      const { sessionId, cwd } = result.cwdChanged;
      void resolveProject(cwd).then((info) => {
        const s = registry.get(sessionId);
        if (s && s.cwd === cwd) {
          s.projectName = info.projectName;
          s.gitBranch = info.gitBranch;
          recompute();
        }
      }).catch(() => {
      });
    }
    if (result.dirty) recompute();
  }
  if (config.clientId) discord.start();
  function getStatus() {
    const focused = registry.focused();
    return {
      discordConnected: discord.isConnected,
      clientIdConfigured: Boolean(config.clientId),
      liveCount: registry.liveCount(),
      activeCount: registry.activeCount(),
      focused: focused ? { projectName: focused.projectName, status: focused.status, action: focused.currentAction } : null,
      presence: composePresence({
        focused,
        liveCount: registry.liveCount(),
        activeCount: registry.activeCount(),
        config
      }),
      sessions: registry.all().map((s) => ({
        sessionId: s.sessionId,
        projectName: s.projectName,
        status: s.status,
        lastEventName: s.lastEventName
      }))
    };
  }
  let server;
  try {
    server = await startServer({
      port: config.port,
      version: VERSION,
      token: config.token,
      debug: opts.debug,
      onHook,
      onShutdown: () => void shutdown("shutdown request"),
      getStatus
    });
  } catch (err) {
    if (err.code === "EADDRINUSE") {
      logger.info(`Port ${config.port} already in use \u2014 another daemon is running. Exiting.`);
      process6.exit(0);
    }
    throw err;
  }
  writeLockfile(config.port);
  logger.info(`ccdp daemon v${VERSION} listening on 127.0.0.1:${config.port}`, { pid: process6.pid });
  const pruneTimer = setInterval(recompute, 6e4);
  pruneTimer.unref?.();
  let shuttingDown = false;
  async function shutdown(reason) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Shutting down (${reason})`);
    clearInterval(pruneTimer);
    throttle.stop();
    await server?.close();
    await discord.destroy();
    removeLockfile();
    process6.exit(0);
  }
  process6.on("SIGINT", () => void shutdown("SIGINT"));
  process6.on("SIGTERM", () => void shutdown("SIGTERM"));
}

// src/hooks/install.ts
import { copyFile, mkdir as mkdir2, readFile as readFile2, rename as rename2, writeFile as writeFile2 } from "fs/promises";
import { homedir } from "os";
import { dirname as dirname2, join as join2 } from "path";
import { fileURLToPath } from "url";
var TAG = "--tag ccdp";
function settingsPath() {
  return join2(homedir(), ".claude", "settings.json");
}
function selfPaths() {
  const here = dirname2(fileURLToPath(import.meta.url));
  const norm = (p) => p.replace(/\\/g, "/");
  return { cliPath: norm(join2(here, "cli.js")), reporterPath: norm(join2(here, "reporter.js")) };
}
function reporterHandler(reporterPath, opts) {
  const tokenArg = opts.token ? ` --token ${opts.token}` : "";
  return {
    type: "command",
    command: `node "${reporterPath}" --port ${opts.port}${tokenArg} ${TAG}`,
    async: true,
    timeout: 5
  };
}
function autostartHandler(cliPath, opts) {
  return {
    type: "command",
    command: `node "${cliPath}" _autostart --port ${opts.port} ${TAG}`,
    async: true,
    timeout: 5
  };
}
function buildManagedHooks(opts) {
  const { cliPath, reporterPath } = selfPaths();
  const reporter = reporterHandler(reporterPath, opts);
  const toolGroup = { matcher: "*", hooks: [reporter] };
  const plainGroup = { hooks: [reporter] };
  return {
    // SessionStart both ensures the daemon is up (autostart) and registers the session (reporter).
    SessionStart: [{ matcher: "*", hooks: [autostartHandler(cliPath, opts), reporter] }],
    UserPromptSubmit: [plainGroup],
    PreToolUse: [toolGroup],
    Notification: [plainGroup],
    Stop: [plainGroup],
    SessionEnd: [plainGroup]
  };
}
function isOurs(handler) {
  return typeof handler === "object" && handler !== null && handler.type === "command" && typeof handler.command === "string" && handler.command.includes(TAG);
}
function stripOurs(groups) {
  return groups.map((g) => ({ ...g, hooks: (Array.isArray(g.hooks) ? g.hooks : []).filter((h) => !isOurs(h)) })).filter((g) => g.hooks.length > 0);
}
async function readSettings(path) {
  try {
    return JSON.parse(await readFile2(path, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return {};
    throw err;
  }
}
async function atomicWriteSettings(path, settings) {
  await mkdir2(dirname2(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await writeFile2(tmp, JSON.stringify(settings, null, 2), "utf8");
  await rename2(tmp, path);
}
async function installHooks(opts) {
  const path = settingsPath();
  const settings = await readSettings(path);
  try {
    await copyFile(path, `${path}.ccdp-backup`);
  } catch {
  }
  const hooks = settings.hooks ??= {};
  const managed = buildManagedHooks(opts);
  for (const [event, groups] of Object.entries(managed)) {
    const existing = Array.isArray(hooks[event]) ? hooks[event] : [];
    hooks[event] = [...stripOurs(existing), ...groups];
  }
  await atomicWriteSettings(path, settings);
  return { path, events: Object.keys(managed) };
}
async function uninstallHooks() {
  const path = settingsPath();
  const settings = await readSettings(path);
  if (!settings.hooks) return { path, removed: false };
  let changed = false;
  for (const event of Object.keys(settings.hooks)) {
    const groups = settings.hooks[event];
    if (!Array.isArray(groups)) continue;
    const cleaned = stripOurs(groups);
    if (cleaned.length !== groups.length || cleaned.some((g, i) => g.hooks.length !== groups[i]?.hooks.length)) {
      changed = true;
    }
    if (cleaned.length > 0) settings.hooks[event] = cleaned;
    else delete settings.hooks[event];
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
  await atomicWriteSettings(path, settings);
  return { path, removed: changed };
}

// src/cli.ts
var argv = process7.argv.slice(2);
var [cmd, ...rest] = argv;
function flag(name) {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : void 0;
}
function has(name) {
  return rest.includes(`--${name}`);
}
function fetchJson(port, path) {
  return new Promise((resolve2) => {
    const req = get({ host: "127.0.0.1", port, path, timeout: 1e3 }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (c) => data += c);
      res.on("end", () => {
        try {
          resolve2(JSON.parse(data));
        } catch {
          resolve2(void 0);
        }
      });
    });
    req.on("error", () => resolve2(void 0));
    req.on("timeout", () => {
      req.destroy();
      resolve2(void 0);
    });
  });
}
async function doAutostart() {
  const port = Number(flag("port")) || (await loadConfig()).port;
  const health = await fetchJson(port, "/health");
  if (!health || health.signature !== HEALTH_SIGNATURE) {
    spawnDetachedSelf(["daemon"]);
  }
  process7.exit(0);
}
function postHook(port, token, body) {
  const data = JSON.stringify(body);
  return new Promise((resolve2) => {
    const headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(data)
    };
    if (token) headers["x-ccdp-token"] = token;
    const req = request({ host: "127.0.0.1", port, path: "/hook", method: "POST", headers, timeout: 1500 }, (res) => {
      res.resume();
      res.on("end", () => resolve2());
    });
    req.on("error", () => resolve2());
    req.on("timeout", () => {
      req.destroy();
      resolve2();
    });
    req.end(data);
  });
}
async function doTest() {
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
    cwd: process7.cwd(),
    tool_name: "Edit",
    tool_input: { file_path: "hello-from-ccdp.ts" }
  });
  console.log("Set a TEST presence. Now check Discord \u2014 you should see 'Playing <your app name>'.");
  console.log("  \u2022 Look at your OWN profile card (click your name/avatar, bottom-left).");
  console.log("  \u2022 If nothing shows: Discord \u2192 Settings \u2192 Activity Privacy \u2192");
  console.log("    'Display current activity as a status message' must be ON.");
  console.log("Clearing in 25s\u2026");
  await new Promise((r) => setTimeout(r, 25e3));
  await postHook(config.port, config.token, { hook_event_name: "SessionEnd", session_id: sid });
  console.log("Test presence cleared.");
}
async function doStatus() {
  const config = await loadConfig();
  const health = await fetchJson(config.port, "/health");
  if (!health) {
    console.log(`daemon: not running (no response on 127.0.0.1:${config.port})`);
    return;
  }
  console.log(`daemon:  running \u2014 pid ${health.pid}, v${health.version}, port ${config.port}`);
  const st = await fetchJson(config.port, "/status");
  if (!st) return;
  console.log(
    `discord: ${st.clientIdConfigured ? st.discordConnected ? "connected" : "not connected" : "no clientId set"}`
  );
  console.log(`terminals: ${st.liveCount ?? 0} live (${st.activeCount ?? 0} active)`);
  if (st.presence) {
    console.log(`presence:  ${st.presence.details ?? ""}${st.presence.state ? ` \u2014 ${st.presence.state}` : ""}`);
  } else {
    console.log("presence:  (cleared)");
  }
}
async function doConfig() {
  const sub = rest[0];
  if (sub === "path") {
    console.log(configFilePath());
    return;
  }
  if (sub === "set") {
    const key = rest[1];
    const value = rest[2];
    if (!key || value === void 0) {
      console.error("usage: ccdp config set <key> <value>");
      process7.exit(1);
    }
    let coerced = value;
    if (key === "port") coerced = Number(value);
    else if (key === "autostart") coerced = value !== "false" && value !== "0";
    const path = await updateConfigFile({ [key]: coerced });
    console.log(`set ${key} = ${String(coerced)} in ${path}`);
    return;
  }
  const config = await loadConfig();
  console.log(`config file: ${configFilePath()}`);
  console.log(JSON.stringify(config, null, 2));
}
async function doInstall() {
  const config = await loadConfig();
  const port = Number(flag("port")) || config.port;
  const token = flag("token") ?? config.token;
  const patch = {};
  if (flag("port")) patch.port = port;
  if (flag("token")) patch.token = token;
  if (Object.keys(patch).length > 0) await updateConfigFile(patch);
  const { path, events } = await installHooks({ port, token });
  console.log(`Installed ccdp hooks into ${path}`);
  console.log(`Events: ${events.join(", ")}`);
  console.log(`Reporting to 127.0.0.1:${port}${token ? " (token auth on)" : ""}`);
  console.log("Restart any running Claude Code sessions so they pick up the new hooks.");
}
async function doUninstall() {
  const { path, removed } = await uninstallHooks();
  console.log(removed ? `Removed ccdp hooks from ${path}` : `No ccdp hooks found in ${path}`);
}
function printHelp() {
  console.log(`ccdp v${VERSION} \u2014 Discord Rich Presence for Claude Code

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
async function main() {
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
    case void 0:
    case "help":
    case "--help":
    case "-h":
      printHelp();
      break;
    default:
      console.error(`Unknown command: ${cmd}
`);
      printHelp();
      process7.exit(1);
  }
}
void main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process7.exit(1);
});
