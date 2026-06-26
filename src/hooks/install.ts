import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Marker substring baked into every command we add, so uninstall can find exactly our handlers. */
const TAG = "--tag ccdp";

interface CommandHandler {
  type: "command";
  command: string;
  async?: boolean;
  timeout?: number;
}
interface HookGroup {
  matcher?: string;
  hooks: unknown[];
}
type Settings = { hooks?: Record<string, HookGroup[]> } & Record<string, unknown>;

export interface InstallOptions {
  port: number;
  token?: string;
}

function settingsPath(): string {
  return join(homedir(), ".claude", "settings.json");
}

function selfPaths(): { cliPath: string; reporterPath: string } {
  const here = dirname(fileURLToPath(import.meta.url));
  const norm = (p: string) => p.replace(/\\/g, "/"); // forward slashes work in cmd, pwsh and bash
  return { cliPath: norm(join(here, "cli.js")), reporterPath: norm(join(here, "reporter.js")) };
}

function reporterHandler(reporterPath: string, opts: InstallOptions): CommandHandler {
  const tokenArg = opts.token ? ` --token ${opts.token}` : "";
  return {
    type: "command",
    command: `node "${reporterPath}" --port ${opts.port}${tokenArg} ${TAG}`,
    async: true,
    timeout: 5,
  };
}

function autostartHandler(cliPath: string, opts: InstallOptions): CommandHandler {
  return {
    type: "command",
    command: `node "${cliPath}" _autostart --port ${opts.port} ${TAG}`,
    async: true,
    timeout: 5,
  };
}

/** The full set of hook groups we manage, keyed by event. */
function buildManagedHooks(opts: InstallOptions): Record<string, HookGroup[]> {
  const { cliPath, reporterPath } = selfPaths();
  const reporter = reporterHandler(reporterPath, opts);
  const toolGroup: HookGroup = { matcher: "*", hooks: [reporter] };
  const plainGroup: HookGroup = { hooks: [reporter] };
  return {
    // SessionStart both ensures the daemon is up (autostart) and registers the session (reporter).
    SessionStart: [{ matcher: "*", hooks: [autostartHandler(cliPath, opts), reporter] }],
    UserPromptSubmit: [plainGroup],
    PreToolUse: [toolGroup],
    Notification: [plainGroup],
    Stop: [plainGroup],
    SessionEnd: [plainGroup],
  };
}

function isOurs(handler: unknown): boolean {
  return (
    typeof handler === "object" &&
    handler !== null &&
    (handler as CommandHandler).type === "command" &&
    typeof (handler as CommandHandler).command === "string" &&
    (handler as CommandHandler).command.includes(TAG)
  );
}

/** Remove our previous handlers from an event's groups, dropping any group left empty. */
function stripOurs(groups: HookGroup[]): HookGroup[] {
  return groups
    .map((g) => ({ ...g, hooks: (Array.isArray(g.hooks) ? g.hooks : []).filter((h) => !isOurs(h)) }))
    .filter((g) => g.hooks.length > 0);
}

async function readSettings(path: string): Promise<Settings> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as Settings;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw err;
  }
}

async function atomicWriteSettings(path: string, settings: Settings): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(settings, null, 2), "utf8");
  await rename(tmp, path);
}

export async function installHooks(opts: InstallOptions): Promise<{ path: string; events: string[] }> {
  const path = settingsPath();
  const settings = await readSettings(path);

  // Back up the existing file once before we touch it.
  try {
    await copyFile(path, `${path}.ccdp-backup`);
  } catch {
    /* no existing file to back up */
  }

  const hooks = (settings.hooks ??= {});
  const managed = buildManagedHooks(opts);
  for (const [event, groups] of Object.entries(managed)) {
    const existing = Array.isArray(hooks[event]) ? hooks[event]! : [];
    hooks[event] = [...stripOurs(existing), ...groups];
  }

  await atomicWriteSettings(path, settings);
  return { path, events: Object.keys(managed) };
}

export async function uninstallHooks(): Promise<{ path: string; removed: boolean }> {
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
