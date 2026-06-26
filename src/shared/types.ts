/** Identifies a daemon of ours on the health endpoint, so we don't fight a stranger on the port. */
export const HEALTH_SIGNATURE = "cc-discord-presence" as const;

/** Action categories — each maps to a Discord small-image asset key. */
export type ActionKind =
  | "edit"
  | "read"
  | "git"
  | "test"
  | "build"
  | "package"
  | "terminal"
  | "search"
  | "web"
  | "robot"
  | "list"
  | "plug"
  | "wait"
  | "idle"
  | "think"
  | "claude";

/** What a session is doing right now, derived from the latest hook. */
export interface CurrentAction {
  /** Noun phrase shown after the spinner word, e.g. "presence.ts", "the tests". Absent for think/wait/idle. */
  target?: string;
  kind: ActionKind;
  /** Truthful verb kept for the small-image tooltip, e.g. "Editing", "Running tests". */
  literalVerb: string;
}

/** In-memory state for a single Claude Code session (one terminal). */
export interface SessionState {
  sessionId: string;
  cwd: string;
  projectName: string;
  gitBranch?: string;
  status: "active" | "idle";
  currentAction: CurrentAction | null;
  /** Spinner word chosen when the current action was set; refreshed each tool-call/think transition. */
  spinnerWord: string;
  /** Drives focus selection and stale-pruning. Epoch ms. */
  lastActivityAt: number;
  /** Drives the elapsed timer. Epoch ms. */
  sessionStartedAt: number;
  subagent?: { type: string; depth: number };
  lastEventName: string;
}

/** Normalized, defensively-parsed hook payload (a tolerant subset of what Claude Code sends). */
export interface HookPayload {
  hookEventName: string;
  sessionId?: string;
  cwd?: string;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  /** Never stored or displayed — typed only so we can explicitly ignore it. */
  prompt?: string;
  source?: string;
  agentType?: string;
  endReason?: string;
  newCwd?: string;
  notificationType?: string;
}

export type PrivacyLevel = "full" | "project" | "generic";
export type VerbStyle = "spinner" | "literal";
export type IdleBehavior = "show" | "clear";
export type TimerMode = "session" | "off";

export interface AppConfig {
  /** Discord Application (Client) ID. Empty string until the user supplies one. */
  clientId: string;
  port: number;
  /** Optional shared bearer token; if set, hooks must send it and the daemon validates it. */
  token?: string;
  privacy: PrivacyLevel;
  verbStyle: VerbStyle;
  idleBehavior: IdleBehavior;
  idleClearMs: number;
  staleSessionMs: number;
  minUpdateIntervalMs: number;
  timer: TimerMode;
  autostart: boolean;
  /**
   * Whether to send image keys to Discord. OFF by default: referencing art-asset keys that haven't
   * been uploaded to the Discord app makes the presence card fail to render. Turn on once you've
   * uploaded assets matching `assets` (`ccdp config set showImages true`).
   */
  showImages: boolean;
  /** Discord art-asset keys (uploaded in the dev portal). */
  assets: {
    large: string;
    icons: Record<ActionKind, string>;
  };
  buttons?: { label: string; url: string }[];
}

/** The presence we want Discord to show. `null` means "clear the presence". */
export interface ComposedActivity {
  details: string;
  state?: string;
  startTimestamp?: number;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  partySize?: number;
  partyMax?: number;
  buttons?: { label: string; url: string }[];
}
