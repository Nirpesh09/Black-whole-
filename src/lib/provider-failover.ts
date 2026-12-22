import type { ModelMessage, AssistantModelMessage, ToolModelMessage } from "ai";

/** Portable context from completed, observable model steps only. */
export class ProviderCheckpoint {
  private seen = new Set<string>();
  private committed = new Set<string>();
  private messages: ModelMessage[] = [];
  private partial = "";
  private unsafe = false;

  observe(chunk: { type: string; toolCallId?: string; delta?: string }): void {
    if (
      (chunk.type === "tool-input-start" || chunk.type === "tool-input-available") &&
      chunk.toolCallId
    ) {
      this.seen.add(chunk.toolCallId);
    }
    if (chunk.type === "finish-step") this.partial = "";
    if (chunk.type === "text-delta" && typeof chunk.delta === "string") {
      this.partial = (this.partial + chunk.delta).slice(-32_000);
    }
  }

  /** SDK onStepFinish supplies cumulative response messages within the attempt. */
  save(response: readonly ModelMessage[]): void {
    const messages: ModelMessage[] = [];
    const calls = new Set<string>();
    const results = new Set<string>();
    for (const message of response) {
      if (message.role !== "assistant" && message.role !== "tool") {
        this.unsafe = true;
        return;
      }
      if (typeof message.content === "string") {
        messages.push({ role: "assistant", content: message.content });
        continue;
      }
      const parts = message.content.flatMap((part) => {
        if (part.type === "reasoning") return [];
        if (part.type === "tool-call") {
          if (part.providerExecuted) this.unsafe = true;
          calls.add(part.toolCallId);
        }
        if (part.type === "tool-result") results.add(part.toolCallId);
        if (part.type === "tool-approval-request" || part.type === "tool-approval-response")
          this.unsafe = true;
        const portable = { ...part };
        if ("providerOptions" in portable) delete portable.providerOptions;
        return [portable];
      });
      if (parts.length)
        messages.push({ role: message.role, content: parts } as
          AssistantModelMessage | ToolModelMessage);
    }
    if ([...calls].some((id) => !results.has(id)) || [...results].some((id) => !calls.has(id))) {
      this.unsafe = true;
      return;
    }
    this.committed = calls;
    this.messages = messages;
  }

  /** Never replay an unresolved or provider-executed tool. */
  continuation(base: readonly ModelMessage[]): ModelMessage[] | null {
    if (this.unsafe || [...this.seen].some((id) => !this.committed.has(id))) return null;
    if (!this.messages.length && !this.partial) return [...base];
    return [
      ...base,
      ...this.messages,
      ...(this.partial ? [{ role: "assistant" as const, content: this.partial }] : []),
      {
        role: "user",
        content:
          "Continue the original request from the completed work above. Preserve the existing context and tool results; do not repeat completed actions. Finish only the remaining work.",
      },
    ];
  }
}

/** Do not reveal a tool-required candidate's unverified prose. Once it
 * actually starts an action, release buffered chunks in the original order.
 * Plain Q&A and continuations after a completed tool stream immediately. */
export class PreToolStreamBuffer<T extends { type: string }> {
  private pending: T[] = [];
  constructor(private ready: boolean) {}

  get released(): boolean {
    return this.ready;
  }

  accept(chunk: T): T[] {
    if (this.ready) return [chunk];
    if (
      chunk.type === "tool-input-start" ||
      chunk.type === "tool-input-available" ||
      chunk.type === "tool-output-available" ||
      chunk.type === "tool-output-error" ||
      chunk.type === "tool-approval-request"
    ) {
      this.ready = true;
      const result = [...this.pending, chunk];
      this.pending = [];
      return result;
    }
    // Bound memory and retry rather than letting a prose-only candidate
    // spend unbounded time or publish a false completion.
    if (this.pending.length >= 4096) throw new Error("No tool calls before stream limit");
    this.pending.push(chunk);
    return [];
  }
}
