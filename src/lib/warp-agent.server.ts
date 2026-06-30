import { generateText } from "ai";
import { getModelProvider } from "./ai-gateway.server";

export interface AgentRunContext {
  agentName: string;
  instructions: string | null;
  automationName: string;
  automationType: string;
  memory: { kind: string; content: string }[];
}

export interface AgentRunResult {
  summary: string;
  output: string;
  memory: { kind: string; content: string; importance: number } | null;
}

const TYPE_GUIDE: Record<string, string> = {
  monitor: "Check the target site's availability and report uptime status, response time, and any issues found.",
  report: "Produce a concise performance summary with key metrics, trends, and one actionable recommendation.",
  leads: "Summarise new lead activity and suggest the next outreach step.",
  alert: "Evaluate the configured metric/threshold and state clearly whether an alert should fire and why.",
  seo: "Review SEO signals (titles, meta, headings, rankings) and flag the single most impactful regression or opportunity.",
  custom: "Carry out the user's plain-English task described in the agent instructions as best you can and report what you did.",
};

export async function runAgentAI(ctx: AgentRunContext): Promise<AgentRunResult> {
  const guide = TYPE_GUIDE[ctx.automationType] ?? TYPE_GUIDE.custom;
  const memoryBlock = ctx.memory.length
    ? ctx.memory.map((m) => `- [${m.kind}] ${m.content}`).join("\n")
    : "(no prior memory)";

  const system = [
    `You are "${ctx.agentName}", an autonomous AI operations agent working 24/7 on behalf of a user.`,
    `Your standing instructions: ${ctx.instructions || "Keep the user's project healthy and informed."}`,
    `You are executing the automation "${ctx.automationName}" (type: ${ctx.automationType}).`,
    `Task guidance: ${guide}`,
    `Use any prior memory below to stay consistent and build on past work.`,
    `Prior memory:\n${memoryBlock}`,
    ``,
    `Respond as strict JSON with exactly these keys:`,
    `{"summary": "<=120 char one-line result", "output": "2-5 sentence detailed report", "memory": "<=140 char durable learning worth remembering, or empty string"}`,
    `Return ONLY the JSON object, no markdown fences.`,
  ].join("\n");

  const { text } = await generateText({
    model: getModelProvider("gemini-flash"),
    messages: [
      { role: "system", content: system },
      { role: "user", content: `Run the "${ctx.automationName}" automation now and report.` },
    ],
  });

  const cleaned = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  let parsed: { summary?: string; output?: string; memory?: string } = {};
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    parsed = { summary: cleaned.slice(0, 120), output: cleaned };
  }

  const summary = (parsed.summary || `Ran "${ctx.automationName}".`).slice(0, 200);
  const output = parsed.output || summary;
  const memoryContent = (parsed.memory || "").trim();

  return {
    summary,
    output,
    memory: memoryContent
      ? { kind: ctx.automationType, content: memoryContent.slice(0, 280), importance: 2 }
      : null,
  };
}
