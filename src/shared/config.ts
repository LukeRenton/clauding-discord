import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import process from "node:process";
import { z } from "zod";
import { configDir, configFilePath } from "./platform.js";
import type { ActionKind, AppConfig } from "./types.js";

// Small action-icon asset keys. Empty by default = not sent (most users upload one large logo, not
// 16 action icons; sending keys for assets that don't exist makes Discord refuse to render the card).
// Fill these in once you've uploaded matching Rich Presence art assets.
const DEFAULT_ICONS: Record<ActionKind, string> = {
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
  claude: "",
};

export const DEFAULT_CONFIG: AppConfig = {
  clientId: "",
  port: 47800,
  privacy: "full",
  verbStyle: "spinner",
  idleBehavior: "show",
  idleClearMs: 60_000,
  staleSessionMs: 20 * 60 * 1000,
  minUpdateIntervalMs: 15_000,
  timer: "session",
  autostart: true,
  showImages: false,
  assets: { large: "claude", icons: { ...DEFAULT_ICONS } },
};

const ButtonSchema = z.object({ label: z.string().min(1), url: z.string().url() });

const ConfigSchema = z.object({
  clientId: z.string().default(""),
  port: z.number().int().min(1).max(65535).default(47800),
  token: z.string().min(1).optional(),
  privacy: z.enum(["full", "project", "generic"]).default("full"),
  verbStyle: z.enum(["spinner", "literal"]).default("spinner"),
  idleBehavior: z.enum(["show", "clear"]).default("show"),
  idleClearMs: z.number().int().nonnegative().default(60_000),
  staleSessionMs: z.number().int().positive().default(20 * 60 * 1000),
  // Discord blanks presence if hammered; floor of 4s, and never need faster than that.
  minUpdateIntervalMs: z.number().int().min(4000).max(60_000).default(15_000),
  timer: z.enum(["session", "off"]).default("session"),
  autostart: z.boolean().default(true),
  showImages: z.boolean().default(false),
  assets: z
    .object({ large: z.string().default("claude"), icons: z.record(z.string()).default({}) })
    .default({ large: "claude", icons: {} }),
  buttons: z.array(ButtonSchema).optional(),
});

function envOverrides(): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  const e = process.env;
  if (e.CCDP_CLIENT_ID) o.clientId = e.CCDP_CLIENT_ID;
  if (e.CCDP_PORT) o.port = Number(e.CCDP_PORT);
  if (e.CCDP_TOKEN) o.token = e.CCDP_TOKEN;
  if (e.CCDP_PRIVACY) o.privacy = e.CCDP_PRIVACY;
  if (e.CCDP_VERB_STYLE) o.verbStyle = e.CCDP_VERB_STYLE;
  if (e.CCDP_IDLE_BEHAVIOR) o.idleBehavior = e.CCDP_IDLE_BEHAVIOR;
  if (e.CCDP_AUTOSTART) o.autostart = e.CCDP_AUTOSTART !== "false" && e.CCDP_AUTOSTART !== "0";
  return o;
}

/**
 * Load config: defaults ⊕ config.json ⊕ CCDP_* env. Missing file is fine (returns defaults).
 * Icons are merged so a partial `assets.icons` in the file only overrides the named kinds.
 */
export async function loadConfig(): Promise<AppConfig> {
  let fileObj: Record<string, unknown> = {};
  try {
    const raw = await readFile(configFilePath(), "utf8");
    fileObj = JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error(`Failed to read config at ${configFilePath()}: ${(err as Error).message}`);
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
      icons: { ...DEFAULT_ICONS, ...(parsed.assets.icons as Partial<Record<ActionKind, string>>) },
    },
  };
}

/** Merge `patch` into config.json (creating the file/dir if needed) with an atomic write. */
export async function updateConfigFile(patch: Record<string, unknown>): Promise<string> {
  let current: Record<string, unknown> = {};
  try {
    current = JSON.parse(await readFile(configFilePath(), "utf8")) as Record<string, unknown>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  const merged = { ...current, ...patch };
  await mkdir(configDir(), { recursive: true });
  const tmp = `${configFilePath()}.tmp`;
  await writeFile(tmp, JSON.stringify(merged, null, 2), "utf8");
  await rename(tmp, configFilePath());
  return configFilePath();
}
