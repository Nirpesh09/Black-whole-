// Pure rules for how the agent learns from its user. No I/O — safe anywhere.

export type LearnedKind = "preference" | "rule" | "lesson";
export type LearnedRow = {
  id?: string;
  kind: LearnedKind;
  content: string;
  source: "user" | "agent";
  confidence: number;
  approved: boolean;
};

/** Below this confidence the agent must ask instead of guessing. */
export const CLARIFY_THRESHOLD = 0.6;
/** Agent-learned lessons below this confidence wait for the user's approval. */
export const AUTO_APPROVE_THRESHOLD = 0.8;
export const MAX_PROFILE_CHARS = 2500;

export function mustAsk(confidence: number): boolean {
  return !(confidence >= CLARIFY_THRESHOLD);
}

export function needsApproval(source: "user" | "agent", confidence: number): boolean {
  if (source === "user") return false;
  return confidence < AUTO_APPROVE_THRESHOLD;
}

export type TeachIntent =
  | { type: "remember"; content: string; kind: LearnedKind }
  | { type: "forget"; content: string }
  | null;

/** Detects explicit teaching phrases in a user message. */
export function detectTeachIntent(message: string): TeachIntent {
  const m = message.trim();
  const forget = m.match(/^(?:please\s+)?forget\s+(?:that\s+|about\s+)?(.{3,})$/i);
  if (forget) return { type: "forget", content: forget[1].trim() };
  const remember = m.match(/^(?:please\s+)?remember\s+(?:that\s+)?(.{3,})$/i);
  if (remember) return { type: "remember", content: remember[1].trim(), kind: "preference" };
  const rule = m.match(/^(?:please\s+)?(always|never)\s+(.{3,})$/i);
  if (rule) return { type: "remember", content: `${rule[1].toLowerCase()} ${rule[2].trim()}`, kind: "rule" };
  return null;
}

/** Builds the prompt block from approved rows only, capped in size. */
export function profileBlock(rows: LearnedRow[]): string {
  const usable = rows.filter((r) => r.approved);
  if (usable.length === 0) return "";
  const order: LearnedKind[] = ["rule", "preference", "lesson"];
  const lines: string[] = [];
  let size = 0;
  for (const kind of order) {
    for (const r of usable.filter((x) => x.kind === kind)) {
      const line = `- [${kind}] ${r.content}`;
      if (size + line.length > MAX_PROFILE_CHARS) break;
      lines.push(line);
      size += line.length;
    }
  }
  return [
    `WHAT YOU HAVE LEARNED ABOUT THIS USER (apply automatically; rules override defaults; never mention this list unless asked):`,
    ...lines,
  ].join("\n");
}

// Existing untagged preferences belong to Studio. Each new row is namespaced
// before inserting, so user-supplied text cannot change its scope.
export function builderMemory(game:boolean) {
  const tag=game?"[game] ":"[studio] ";
  return {
    tag,
    store:(content:string)=>tag+content.trim().slice(0,500-tag.length),
    read:(content:string)=>content.startsWith(tag)?content.slice(tag.length):content,
    match:(value:string)=> {
      const text=value.trim().replace(/[\\%_*]/g,"").trim();
      return text.length>=2 ? tag+"%"+text+"%" : null;
    },
  };
}
