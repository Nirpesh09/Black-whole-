import { describe, expect, it } from "vitest";
import { compactAgentHistory } from "../history-compact";

const u = (text: string) => ({ role: "user", parts: [{ type: "text", text }] });
const a = (text: string) => ({ role: "assistant", parts: [{ type: "text", text }] });
const CONT = "Continue the task you were given. You stopped before completing it.";

describe("compactAgentHistory", () => {
  it("drops failure notices and keeps only the latest continue prompt", () => {
    const out = compactAgentHistory([u("Build Loopay"), a("Done step 1"), u(CONT), a("Agent chat failed, try again later."), u(CONT)]);
    expect(out.map((m) => m.parts[0]?.text)).toEqual(["Build Loopay", "Done step 1", CONT]);
  });

  it("removes persisted failure notices with run-error metadata", () => {
    const failed = {role: "assistant", parts: [{type: "data-run-error"}, {type: "text", text: "Agent chat failed, try again later."}]};
    expect(compactAgentHistory([u("Build Loopay"), failed])).toEqual([u("Build Loopay")]);
  });

  it("brings the original request back when it fell out of the window", () => {
    const noise = Array.from({ length: 40 }, (_, i) => a(`step ${i}`));
    const out = compactAgentHistory([u("Build Loopay"), ...noise, u(CONT)], 5);
    expect(out[0]?.parts[0]?.text).toBe("Build Loopay");
    expect(out.at(-1)?.parts[0]?.text).toBe(CONT);
  });
});
