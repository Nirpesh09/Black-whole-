/**
 * Keeps a build conversation usable after failed runs.
 *
 * A project whose runs failed repeatedly collects pairs of "Continue the
 * task…" prompts and "Agent chat failed" notices. The model only sees the
 * last 30 turns, so the original request falls out of view and every new
 * round answers a wall of failures with no tool calls ("no actions").
 */
type Part = { type?: unknown; text?: unknown };
type Msg = { role: string; parts?: Part[] };

const FAILURE_NOTICE =
  /^(agent chat failed|the agent replied without running anything|the ai service (rejected|couldn't)|the requested model is unavailable)/i;
const CONTINUE_PROMPT = /^(continue the task you were given|\[continuing an interrupted run)/i;

function textOf(m: Msg): string {
  return (m.parts ?? [])
    .filter((p) => p?.type === "text" && typeof p.text === "string")
    .map((p) => p.text as string)
    .join("\n")
    .trim();
}

function hasNonText(m: Msg): boolean {
  return (m.parts ?? []).some((p) => typeof p?.type === "string" && p.type !== "text" && p.type !== "step-start" && !p.type.startsWith("data-"));
}

export function isFailureNotice(m: Msg): boolean {
  return m.role === "assistant" && !hasNonText(m) && FAILURE_NOTICE.test(textOf(m));
}

export function isContinuePrompt(m: Msg): boolean {
  return m.role === "user" && CONTINUE_PROMPT.test(textOf(m));
}

export function compactAgentHistory<T extends Msg>(messages: T[], keep = 30): T[] {
  const lastContinue = messages.reduce((acc, m, i) => (isContinuePrompt(m) ? i : acc), -1);
  const cleaned = messages.filter(
    (m, i) => !isFailureNotice(m) && (!isContinuePrompt(m) || i === lastContinue),
  );
  const window = cleaned.slice(-keep);
  const hasRealRequest = window.some((m) => m.role === "user" && !isContinuePrompt(m));
  if (hasRealRequest) return window;
  const original = [...cleaned]
    .reverse()
    .find((m) => m.role === "user" && !isContinuePrompt(m) && textOf(m).length > 0);
  return original ? [original, ...window.filter((m) => m !== original)] : window;
}
