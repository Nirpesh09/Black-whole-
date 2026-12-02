import { describe, expect, it } from "vitest";
import { relayAgentStream } from "../relay-agent-stream";
describe("agent stream lifecycle", () => {
  it("waits for tool output and defers finish until after the summary", async () => {
    const events: string[] = [];
    let controller: ReadableStreamDefaultController<{type: string}> | undefined;
    const stream = new ReadableStream<{type: string}>({start(c) {controller = c;}});
    const result = relayAgentStream(stream, c => events.push(c.type));
    controller?.enqueue({type: "tool-input-available"});
    await Promise.resolve();
    expect(events).toEqual(["tool-input-available"]);
    controller?.enqueue({type: "tool-output-available"});
    controller?.enqueue({type: "finish"});
    controller?.close();
    const finish = await result;
    events.push("summary");
    if (finish) events.push(finish.type);
    expect(events).toEqual(["tool-input-available", "tool-output-available", "summary", "finish"]);
  });
  it("does not forward intermediate provider errors before fallback is decided", async () => {
    const stream = new ReadableStream<{type: string}>({start(c) {
      c.enqueue({type: "error"}); c.close();
    }});
    const events: string[] = [];
    expect(await relayAgentStream(stream,c=>events.push(c.type))).toBeNull();
    expect(events).toEqual([]);
  });
});
