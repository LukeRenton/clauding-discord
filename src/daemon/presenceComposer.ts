import type { ActionKind, AppConfig, ComposedActivity, CurrentAction, SessionState } from "../shared/types.js";

export interface ComposeInput {
  focused: SessionState | undefined;
  liveCount: number;
  activeCount: number;
  config: AppConfig;
}

const MAX_FIELD = 128; // Discord truncates presence text fields around here.

function clamp(s: string): string {
  return s.length > MAX_FIELD ? s.slice(0, MAX_FIELD - 1) + "…" : s;
}

/** Apply privacy to an action's target. File names are the only sensitive part. */
function redactTarget(action: CurrentAction, privacy: AppConfig["privacy"]): string | undefined {
  if (privacy === "generic" || !action.target) return undefined;
  if (privacy === "project" && (action.kind === "edit" || action.kind === "read")) return "a file";
  return action.target;
}

function activeDetails(focused: SessionState, config: AppConfig): string {
  const action = focused.currentAction;
  if (config.privacy === "generic") return "Working in Claude Code";

  // No action yet (just started) → a gentle "starting" spinner.
  if (!action) return config.verbStyle === "literal" ? "Working…" : `${focused.spinnerWord}…`;

  // Waiting/thinking are states, not activities — render them meaningfully regardless of verb style.
  if (action.kind === "wait") return "Waiting for input";
  if (action.kind === "think") {
    return config.verbStyle === "literal" ? "Thinking…" : `${focused.spinnerWord}…`;
  }

  const verb = config.verbStyle === "literal" ? action.literalVerb : focused.spinnerWord;
  const target = redactTarget(action, config.privacy);
  return target ? `${verb} ${target}` : `${verb}…`;
}

/**
 * Compose the single Discord presence from the focused session + aggregate counts.
 * Pure: no I/O, no clock. Returns `null` to signal "clear the presence".
 */
export function composePresence(input: ComposeInput): ComposedActivity | null {
  const { focused, liveCount, activeCount, config } = input;
  if (!focused || liveCount === 0) return null;

  const isIdle = focused.status === "idle";
  const allIdle = activeCount === 0;
  if (isIdle && config.idleBehavior === "clear" && allIdle) return null;

  const project = config.privacy === "generic" ? undefined : focused.projectName || undefined;
  const countSuffix = liveCount > 1 ? `${liveCount} terminals` : undefined;

  let details: string;
  let state: string | undefined;
  if (isIdle) {
    details = config.privacy === "generic" ? "Idle" : project ? `Idle in ${project}` : "Idle";
    state = countSuffix; // project is already in `details`; avoid repeating it
  } else {
    details = activeDetails(focused, config);
    state = project ? (countSuffix ? `in ${project} · ${countSuffix}` : `in ${project}`) : countSuffix;
  }

  const kind: ActionKind = isIdle ? "idle" : focused.currentAction?.kind ?? "claude";

  const smallImageText =
    config.privacy === "generic" ? "Claude Code" : isIdle ? "Idle" : focused.currentAction?.literalVerb ?? "Working";

  let largeImageText = "Claude Code";
  if (config.privacy !== "generic" && focused.projectName) {
    largeImageText = focused.gitBranch ? `${focused.projectName} • ${focused.gitBranch}` : focused.projectName;
  }

  const activity: ComposedActivity = { details: clamp(details) };

  // Only attach images when enabled AND a key is actually configured — referencing an asset key
  // that hasn't been uploaded makes Discord refuse to render the whole presence card.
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

  // Party renders Discord's "(x of y)" — only meaningful with multiple terminals and some active.
  if (liveCount > 1 && activeCount >= 1) {
    activity.partySize = activeCount;
    activity.partyMax = liveCount;
  }

  if (config.buttons && config.buttons.length > 0) {
    activity.buttons = config.buttons.slice(0, 2);
  }

  return activity;
}
