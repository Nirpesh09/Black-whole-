import type { UIMessage } from "ai";

/** Consume the UI-message parts already mapped by getThreadMessages. */
export function threadRowToMessage(row: {
  id: string;
  role: string;
  parts: unknown;
}): UIMessage {
  return {
    id: row.id,
    role: row.role === "user" ? "user" : "assistant",
    parts: Array.isArray(row.parts) ? row.parts as UIMessage["parts"] : [],
  };
}