type HistoryTurn = { role: string; parts: unknown[]; createdAt: string };

function userText(turn: unknown): string {
  const message = turn as { role?: string; parts?: unknown[] } | null;
  if (message?.role !== "user" || !Array.isArray(message.parts)) return "";
  return message.parts
    .map((part) => {
      const item = part as { type?: string; text?: unknown } | null;
      return item?.type === "text" && typeof item.text === "string" ? item.text : "";
    })
    .filter(Boolean)
    .join("\n")
    .trim();
}

/** The DB uses its own message IDs, so require a matching user turn saved after the job began. */
export function hasSavedQueuedUserTurn(
  original: readonly unknown[],
  history: readonly HistoryTurn[],
  queuedAt: string,
): boolean {
  const latestUser = [...original]
    .reverse()
    .find((turn) => (turn as { role?: unknown } | null)?.role === "user");
  const prompt = userText(latestUser);
  const watermark = Date.parse(queuedAt);
  if (!prompt || !Number.isFinite(watermark)) return false;
  // Millisecond ties are ambiguous: JS timestamps have lower precision than Postgres.
  return history.some(
    (turn) => Date.parse(turn.createdAt) > watermark && userText(turn) === prompt,
  );
}
