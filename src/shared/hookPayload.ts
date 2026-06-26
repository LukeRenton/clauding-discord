import { z } from "zod";
import type { HookPayload } from "./types.js";

/**
 * Tolerant parse of a raw hook POST body. Claude Code sends snake_case; we also accept camelCase
 * (and any extra/unknown keys) so a schema drift in either direction never drops an event.
 */
const RawSchema = z
  .object({
    hook_event_name: z.string().optional(),
    hookEventName: z.string().optional(),
    session_id: z.string().optional(),
    sessionId: z.string().optional(),
    cwd: z.string().optional(),
    tool_name: z.string().optional(),
    toolName: z.string().optional(),
    tool_input: z.record(z.unknown()).optional(),
    toolInput: z.record(z.unknown()).optional(),
    prompt: z.string().optional(),
    source: z.string().optional(),
    agent_type: z.string().optional(),
    end_reason: z.string().optional(),
    new_cwd: z.string().optional(),
    notification_type: z.string().optional(),
  })
  .passthrough();

export function normalizeHookPayload(raw: unknown): HookPayload | null {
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
    notificationType: d.notification_type,
  };
}
