import type { CurrentAction } from "../shared/types.js";

/** Last path segment, tolerant of both / and \ separators (paths may arrive in either form). */
function lastPathSegment(p: string): string {
  const norm = p.replace(/[\\/]+$/, "");
  const idx = Math.max(norm.lastIndexOf("/"), norm.lastIndexOf("\\"));
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function fileTarget(input: Record<string, unknown> | undefined): string | undefined {
  const p = input?.["file_path"] ?? input?.["path"] ?? input?.["notebook_path"];
  if (typeof p === "string" && p.length > 0) return lastPathSegment(p);
  return undefined;
}

function agentTarget(input: Record<string, unknown> | undefined): string {
  const t = input?.["subagent_type"];
  return typeof t === "string" && t.length > 0 ? `the ${t} agent` : "an agent";
}

function gitSubcommand(lc: string): string | undefined {
  const m = /\bgit\s+((?:-\S+\s+)*)([a-z][a-z-]*)/.exec(lc);
  return m?.[2];
}

const TEST_RE =
  /\b(jest|vitest|pytest|mocha|rspec|phpunit)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|\b(go|cargo)\s+test\b|\bpython\s+-m\s+pytest\b/;
const BUILD_RE =
  /\b(tsc|webpack|rollup|esbuild)\b|\b(npm|pnpm|yarn|bun)\s+(run\s+)?build\b|\b(go|cargo)\s+build\b|\b(make|gradle|mvn)\b|\bvite\s+build\b/;
const INSTALL_RE =
  /\b(npm|pnpm|yarn|bun)\s+(install|i|add|ci)\b|\bpip3?\s+install\b|\bcargo\s+add\b|\bgo\s+(get|mod)\b|\bbundle\s+install\b/;

function mapBash(input: Record<string, unknown> | undefined): CurrentAction {
  const cmd = typeof input?.["command"] === "string" ? (input["command"] as string) : "";
  const lc = cmd.toLowerCase();

  if (/\bgit\b/.test(lc)) {
    const sub = gitSubcommand(lc);
    return { target: "the repo", kind: "git", literalVerb: sub ? `Running git ${sub}` : "Running git" };
  }
  if (TEST_RE.test(lc)) return { target: "the tests", kind: "test", literalVerb: "Running tests" };
  if (BUILD_RE.test(lc)) return { target: "the project", kind: "build", literalVerb: "Building" };
  if (INSTALL_RE.test(lc)) return { target: "dependencies", kind: "package", literalVerb: "Installing" };
  return { target: "a command", kind: "terminal", literalVerb: "Running a command" };
}

/**
 * Map a tool invocation to a human-readable action. The returned `target` is the most detailed
 * form (file basenames etc.); privacy redaction happens later in the presence composer.
 */
export function mapToolToAction(
  toolName: string | undefined,
  toolInput: Record<string, unknown> | undefined,
): CurrentAction {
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
