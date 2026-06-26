import { execFile } from "node:child_process";
import { basename, dirname, resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);

export interface ProjectInfo {
  projectName: string;
  gitBranch?: string;
}

// Cached by cwd. claude-squad worktrees have a stable cwd↔branch mapping, so caching is safe;
// CwdChanged drives re-resolution when a session actually moves.
const cache = new Map<string, ProjectInfo>();

function lastSegment(p: string): string {
  const norm = p.replace(/[\\/]+$/, "");
  return basename(norm) || norm;
}

/**
 * Resolve a human project name (the main repo name, even for git worktrees) and current branch.
 * Best-effort and cached: never throws, falls back to the cwd's basename when git isn't available.
 * Runs git off the hook hot path (called by the daemon after an event, not inside the handler).
 */
export async function resolveProject(cwd: string): Promise<ProjectInfo> {
  if (!cwd) return { projectName: "" };
  const cached = cache.get(cwd);
  if (cached) return cached;

  let projectName = lastSegment(cwd);
  let gitBranch: string | undefined;

  try {
    const [{ stdout: commonDirOut }, { stdout: branchOut }] = await Promise.all([
      exec("git", ["-C", cwd, "rev-parse", "--git-common-dir"], { timeout: 2000, windowsHide: true }),
      exec("git", ["-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 2000, windowsHide: true }),
    ]);
    const common = resolve(cwd, commonDirOut.trim());
    const repoRoot = basename(common) === ".git" ? dirname(common) : common;
    if (repoRoot) projectName = lastSegment(repoRoot);
    const branch = branchOut.trim();
    if (branch && branch !== "HEAD") gitBranch = branch;
  } catch {
    // Not a git repo, or git not installed — keep the cwd-basename fallback.
  }

  const info: ProjectInfo = gitBranch ? { projectName, gitBranch } : { projectName };
  cache.set(cwd, info);
  return info;
}
