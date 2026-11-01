import { strict as assert } from "node:assert";
import { Chat } from "@ai-sdk/react";
import { threadRowToMessage } from "./agent-thread-messages";

const parts = [
  { type: "text", text: "Here is the saved result." },
  { type: "tool-web_search", toolCallId: "search-1", state: "output-available", input: { query: "saved" }, output: { results: [] } },
];
const user = threadRowToMessage({ id: "user-1", role: "user", parts: [{ type: "text", text: "My earlier question" }] });
const assistant = threadRowToMessage({ id: "assistant-1", role: "assistant", parts });
assert.equal(user.role, "user");
assert.equal(assistant.role, "assistant");
assert.deepEqual(assistant.parts, parts);
assert.deepEqual(threadRowToMessage({ id: "empty-1", role: "assistant", parts: null }).parts, []);
const chat = new Chat({ messages: [user, assistant] });
assert.deepEqual(chat.messages, [user, assistant]);
assert.equal(chat.messages.length, 2);
console.log("agent-thread-messages: saved text, tools, roles and SDK history checks passed");