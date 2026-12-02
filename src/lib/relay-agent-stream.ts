/** Await actual stream consumption: SDK writer.merge() schedules work and returns void. */
export async function relayAgentStream<T extends { type: string }>(
  stream: ReadableStream<T>,
  write: (chunk: T) => void,
): Promise<T | null> {
  const reader = stream.getReader();
  let finish: T | null = null;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value.type === "finish") finish = next.value;
      // The caller records provider failures and emits a single final error
      // after its existing fallback policy, not an intermediate fatal chunk.
      else if (next.value.type !== "error") write(next.value);
    }
    return finish;
  } finally {
    reader.releaseLock();
  }
}
