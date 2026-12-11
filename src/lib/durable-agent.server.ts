// Durable background agent — the worker core.
//
// One invocation = one bounded slice (edge/serverless wall-clock limits):
//   claim lease -> one model turn -> execute its tool calls for real ->
//   append events -> save checkpoint -> release lease -> chain the next slice.
//
// Nothing here is simulated: real Postgres rows, a real Gemini call through the
// project's own key, real HTTP fetches, real file rows. Every tool call is
// idempotent by toolCallId, so a retried slice cannot double-execute.
import { generateText, type ToolSet } from "ai";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";
import { z } from "zod";
import { agentRunsDb } from "./agent-runs.server";
import { geminiModel, geminiProvider } from "./agent-ai.server";

/** A run may pin its own model id; otherwise the provider default is used. */
function geminiProviderFor(id: string) {
  return geminiProvider()(id);
}

const LEASE_MS = 90_000;
const SLICE_BUDGET_MS = 100_000;
const MAX_VERIFY_ATTEMPTS = 3;
const MAX_TOOL_RETRIES = 3;
const FETCH_TIMEOUT_MS = 12_000;
const FETCH_ALLOWLIST = [
  "hn.algolia.com",
  "en.wikipedia.org",
  "wikipedia.org",
  "api.github.com",
  "raw.githubusercontent.com",
  "jsonplaceholder.typicode.com",
  "news.ycombinator.com",
  "duckduckgo.com",
  "html.duckduckgo.com",
];

export const DURABLE_TABLE = "durable_agent_runs";

type Db = ReturnType<typeof agentRunsDb>;

export type DurableRun = {
  id: string;
  user_id: string;
  project_id: string | null;
  goal: string;
  acceptance_criteria: string[];
  status: string;
  step_count: number;
  max_steps: number;
  max_tokens_budget: number;
  tokens_used: number;
  deadline_at: string | null;
  lease_owner: string | null;
  lease_expires_at: string;
  heartbeat_at: string;
  checkpoint: Record<string, unknown>;
  error: string | null;
  cancel_requested: boolean;
  verify_attempts: number;
  model: string | null;
};

const TOOL_DEFS = {
  write_file: {
    description: "Write a file into this run's workspace. Overwrites an existing path.",
    parameters: z.object({ path: z.string(), content: z.string() }),
  },
  read_file: {
    description: "Read a file from this run's workspace.",
    parameters: z.object({ path: z.string() }),
  },
  http_fetch: {
    description: `Fetch an allowed public URL and return its text (first 8000 chars). Allowed hosts: ${FETCH_ALLOWLIST.join(", ")}`,
    parameters: z.object({ url: z.string() }),
  },
  web_search: {
    description: "Search the live web. Returns titles, URLs and snippets.",
    parameters: z.object({ query: z.string() }),
  },
  finish: {
    description: "Declare the goal done. The run then goes to an independent verification pass.",
    parameters: z.object({ summary: z.string() }),
  },
} as const;

const SYSTEM = `You are a durable autonomous agent. You work step by step with tools until the goal is met.
Rules:
- Do the work with tools; never describe work you did not actually do.
- write_file is how you produce deliverables.
- When the deliverable is genuinely complete, call finish with a short summary.
- Be terse. One tool call per turn where possible.`;

const VERIFIER_SYSTEM = `You are a strict verifier. You are given a goal, acceptance criteria, the files the agent wrote, and the tool results.
Check the real artefacts against the criteria. Reply with JSON only:
{"pass": true|false, "reasons": ["..."]}
Fail if any criterion is unmet, if files are missing, or if content looks invented rather than taken from tool output.`;

function nowIso(): string {
  return new Date().toISOString();
}

export async function getRun(runId: string): Promise<DurableRun | null> {
  const db = agentRunsDb();
  const { data, error } = await db.from(DURABLE_TABLE).select("*").eq("id", runId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as DurableRun) ?? null;
}

/** Next monotonic seq for this run. Events are append-only and unique per run. */
async function nextSeq(db: Db, runId: string): Promise<number> {
  const { data, error } = await db
    .from("agent_events")
    .select("seq")
    .eq("run_id", runId)
    .order("seq", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const last = (data?.[0] as { seq?: number } | undefined)?.seq ?? 0;
  return last + 1;
}

export async function appendEvent(
  runId: string,
  type: "thinking" | "tool_call" | "tool_result" | "message" | "status" | "error" | "done",
  payload: Record<string, unknown>,
): Promise<number> {
  const db = agentRunsDb();
  const seq = await nextSeq(db, runId);
  const { error } = await db
    .from("agent_events")
    .insert({ run_id: runId, seq, type, payload });
  if (error) throw new Error(error.message);
  return seq;
}

async function patchRun(runId: string, patch: Record<string, unknown>): Promise<void> {
  const db = agentRunsDb();
  const { error } = await db.from(DURABLE_TABLE).update(patch).eq("id", runId);
  if (error) throw new Error(error.message);
}

/**
 * Atomically-ish lease claim. Postgres has no CAS through PostgREST, so the
 * claim is a conditional update plus a read-back of the owner token: a racing
 * caller sees a different owner and backs off.
 */
export async function claimLease(runId: string, owner: string): Promise<boolean> {
  const db = agentRunsDb();
  const run = await getRun(runId);
  if (!run) return false;
  const expired = new Date(run.lease_expires_at ?? 0).getTime() < Date.now();
  if (run.lease_owner && run.lease_owner !== owner && !expired) return false;
  const expires = new Date(Date.now() + LEASE_MS).toISOString();
  const { error } = await db
    .from(DURABLE_TABLE)
    .update({ lease_owner: owner, lease_expires_at: expires, heartbeat_at: nowIso() })
    .eq("id", runId);
  if (error) return false;
  const after = await getRun(runId);
  return after?.lease_owner === owner;
}

async function releaseLease(runId: string, owner: string): Promise<void> {
  const db = agentRunsDb();
  await db
    .from(DURABLE_TABLE)
    .update({ lease_expires_at: new Date(0).toISOString(), lease_owner: null })
    .eq("id", runId)
    .eq("lease_owner", owner);
}

// ---------------------------------------------------------------------------
// real tools
// ---------------------------------------------------------------------------

async function readFileRow(runId: string, path: string): Promise<string | null> {
  const db = agentRunsDb();
  const { data } = await db
    .from("agent_files")
    .select("content")
    .eq("run_id", runId)
    .eq("path", path)
    .maybeSingle();
  return (data as { content?: string } | null)?.content ?? null;
}

async function writeFileRow(runId: string, path: string, content: string): Promise<number> {
  const db = agentRunsDb();
  const existing = await db
    .from("agent_files")
    .select("id, version")
    .eq("run_id", runId)
    .eq("path", path)
    .maybeSingle();
  const row = existing.data as { id: string; version: number } | null;
  if (row) {
    const { error } = await db
      .from("agent_files")
      .update({ content, version: row.version + 1, updated_at: nowIso() })
      .eq("id", row.id);
    if (error) throw new Error(error.message);
    return row.version + 1;
  }
  const { error } = await db
    .from("agent_files")
    .insert({ run_id: runId, path, content, version: 1 });
  if (error) throw new Error(error.message);
  return 1;
}

function hostAllowed(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return FETCH_ALLOWLIST.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

async function httpFetch(url: string): Promise<string> {
  if (!hostAllowed(url)) {
    throw new Error(`host not allowed: ${url}. Allowed: ${FETCH_ALLOWLIST.join(", ")}`);
  }
  // Manual redirect handling: every hop must stay on the allowlist, so a
  // 302 off the allowlist (or to a private address) is refused instead of
  // followed blindly. The body is capped on the wire, not after res.text().
  // Residual TOCTOU risk: fetch() re-resolves DNS itself, so the app does
  // not connect to the exact address checked — a DNS-rebinding host could
  // pass the allowlist check and resolve privately at fetch time. The
  // allowlist (public hosts only) is the mitigation; the checked IP is
  // not pinned.
  let current = url;
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": "BlackWholeDurableAgent/1.0" },
    });
    const location = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && location) {
      await r.arrayBuffer().catch(() => null); // drain
      const next = new URL(location, current).toString();
      if (!hostAllowed(next)) {
        throw new Error(`redirect target not allowed: ${next}`);
      }
      current = next;
      continue;
    }
    res = r;
    break;
  }
  if (!res) throw new Error("too many redirects");
  // Cap on the wire: read at most 8001 bytes, then stop — a huge body is
  // never buffered in full.
  const reader = res.body?.getReader();
  let text = "";
  if (reader) {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 8000) {
        const keep = 8000 - (total - value.byteLength);
        if (keep > 0) chunks.push(value.subarray(0, keep));
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        break;
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder().decode(merged);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${current}: ${text.slice(0, 200)}`);
  return text.slice(0, 8000);
}

/** Real search: DuckDuckGo's HTML endpoint, parsed. No mock results. */
async function webSearch(query: string): Promise<string> {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const html = await httpFetch(url);
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && results.length < 8) {
    const href = decodeURIComponent(m[1].replace(/^\/l\/\?uddg=/, "").split("&rut=")[0]);
    const title = m[2].replace(/<[^>]+>/g, "").trim();
    if (href.startsWith("http")) results.push({ title, url: href, snippet: "" });
  }
  if (!results.length) throw new Error("search returned no parseable results");
  return results.map((r, i) => `${i + 1}. ${r.title}\n${r.url}`).join("\n\n");
}

type ToolOutput = { summary: string; data?: unknown; finished?: boolean };

async function executeTool(
  runId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolOutput> {
  switch (name) {
    case "write_file": {
      const path = String(args.path ?? "");
      const content = String(args.content ?? "");
      if (!path) throw new Error("write_file needs a path");
      const version = await writeFileRow(runId, path, content);
      return { summary: `wrote ${path} v${version} (${content.length} chars)`, data: { path, version } };
    }
    case "read_file": {
      const path = String(args.path ?? "");
      const content = await readFileRow(runId, path);
      if (content === null) throw new Error(`no such file: ${path}`);
      return { summary: `read ${path} (${content.length} chars)`, data: { path, content: content.slice(0, 8000) } };
    }
    case "http_fetch": {
      const url = String(args.url ?? "");
      const text = await httpFetch(url);
      return { summary: `fetched ${url} (${text.length} chars)`, data: { url, text } };
    }
    case "web_search": {
      const q = String(args.query ?? "");
      const results = await webSearch(q);
      return { summary: `search "${q}"`, data: { query: q, results } };
    }
    case "finish":
      return { summary: String(args.summary ?? "finished"), finished: true };
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function signature(name: string, args: unknown): string {
  return `${name}:${JSON.stringify(args ?? {})}`;
}

// ---------------------------------------------------------------------------
// verification
// ---------------------------------------------------------------------------

function parseVerdict(text: string): { pass: boolean; reasons: string[] } {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1)) as { pass?: unknown; reasons?: unknown };
      return {
        pass: parsed.pass === true,
        reasons: Array.isArray(parsed.reasons) ? parsed.reasons.map(String) : [],
      };
    } catch {
      /* fall through */
    }
  }
  const pass = /\bpass\b/i.test(text) && !/\bfail\b/i.test(text);
  return { pass, reasons: pass ? [] : ["verifier reply was not parseable as JSON"] };
}

async function verify(run: DurableRun): Promise<{ pass: boolean; reasons: string[] }> {
  const db = agentRunsDb();
  const { data: files } = await db
    .from("agent_files")
    .select("path, content, version")
    .eq("run_id", run.id)
    .order("path");
  const { data: results } = await db
    .from("agent_events")
    .select("type, payload")
    .eq("run_id", run.id)
    .in("type", ["tool_result", "message"])
    .order("seq", { ascending: true })
    .limit(40);

  const filesBlock = (files ?? [])
    .map((f) => {
      const row = f as { path: string; content: string; version: number };
      return `--- ${row.path} (v${row.version}) ---\n${row.content.slice(0, 4000)}`;
    })
    .join("\n\n");
  const resultBlock = (results ?? [])
    .map((r) => {
      const row = r as { type: string; payload: Record<string, unknown> };
      return `${row.type}: ${String(row.payload?.summary ?? JSON.stringify(row.payload).slice(0, 300))}`;
    })
    .join("\n");

  const model = run.model ? geminiProviderFor(run.model) : geminiModel("flash");
  const out = await generateText({
    model,
    system: VERIFIER_SYSTEM,
    prompt: [
      `GOAL:\n${run.goal}`,
      `ACCEPTANCE CRITERIA:\n${(run.acceptance_criteria ?? []).map((c, i) => `${i + 1}. ${c}`).join("\n")}`,
      `FILES THE AGENT WROTE:\n${filesBlock || "(none)"}`,
      `RECENT TOOL RESULTS:\n${resultBlock || "(none)"}`,
    ].join("\n\n"),
    abortSignal: AbortSignal.timeout(60_000),
  });
  return parseVerdict(out.text ?? "");
}

// ---------------------------------------------------------------------------
// one slice
// ---------------------------------------------------------------------------

export type SliceResult = {
  run_id: string;
  action: "idle" | "stepped" | "verified" | "completed" | "failed" | "paused_budget" | "cancelled" | "deferred";
  step?: number;
  next?: boolean;
  detail?: string;
};

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

export async function runSlice(runId: string): Promise<SliceResult> {
  const owner = crypto.randomUUID();
  const claimed = await claimLease(runId, owner);
  if (!claimed) return { run_id: runId, action: "idle", detail: "lease held by another worker" };

  let chain = false;
  try {
    let run = await getRun(runId);
    if (!run) throw new Error("run not found");

    if (run.cancel_requested && run.status !== "cancelled") {
      await patchRun(runId, { status: "cancelled", lease_expires_at: new Date(0).toISOString() });
      await appendEvent(runId, "status", { status: "cancelled", reason: "user cancelled" });
      await appendEvent(runId, "done", { status: "cancelled" });
      return { run_id: runId, action: "cancelled" };
    }
    if (["completed", "failed", "cancelled"].includes(run.status)) {
      return { run_id: runId, action: "idle", detail: `terminal: ${run.status}` };
    }

    // ---- limits -----------------------------------------------------------
    if (run.deadline_at && new Date(run.deadline_at).getTime() < Date.now()) {
      await patchRun(runId, {
        status: "failed",
        error: "deadline reached before the goal was verified",
        lease_expires_at: new Date(0).toISOString(),
      });
      await appendEvent(runId, "error", { message: "deadline reached" });
      await appendEvent(runId, "done", { status: "failed" });
      return { run_id: runId, action: "failed", detail: "deadline" };
    }
    if (run.step_count >= run.max_steps) {
      await patchRun(runId, { status: "paused_budget", lease_expires_at: new Date(0).toISOString() });
      await appendEvent(runId, "status", {
        status: "paused_budget",
        reason: `step budget reached (${run.step_count}/${run.max_steps})`,
      });
      return { run_id: runId, action: "paused_budget" };
    }
    if (run.tokens_used >= run.max_tokens_budget) {
      await patchRun(runId, { status: "paused_budget", lease_expires_at: new Date(0).toISOString() });
      await appendEvent(runId, "status", {
        status: "paused_budget",
        reason: `token budget reached (${run.tokens_used}/${run.max_tokens_budget})`,
      });
      return { run_id: runId, action: "paused_budget" };
    }

    if (run.status === "queued") {
      await patchRun(runId, { status: "running" });
      await appendEvent(runId, "status", { status: "running" });
      run = { ...run, status: "running" };
    }

    // A run that failed verification resumes here with the reasons in context.
    const checkpoint = (run.checkpoint ?? {}) as {
      messages?: Array<{ role: "user" | "assistant"; content: string }>;
      scratchpad?: string;
      toolSignatures?: string[];
      corrections?: number;
    };
    const history = Array.isArray(checkpoint.messages) ? checkpoint.messages : [];
    const transcript = history
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join("\n\n");

    const tools: ToolSet = {
      write_file: {
        description: TOOL_DEFS.write_file.description,
        inputSchema: TOOL_DEFS.write_file.parameters,
      },
      read_file: {
        description: TOOL_DEFS.read_file.description,
        inputSchema: TOOL_DEFS.read_file.parameters,
      },
      http_fetch: {
        description: TOOL_DEFS.http_fetch.description,
        inputSchema: TOOL_DEFS.http_fetch.parameters,
      },
      web_search: {
        description: TOOL_DEFS.web_search.description,
        inputSchema: TOOL_DEFS.web_search.parameters,
      },
      finish: {
        description: TOOL_DEFS.finish.description,
        inputSchema: TOOL_DEFS.finish.parameters,
      },
    };

    const prompt = [
      `GOAL:\n${run.goal}`,
      `ACCEPTANCE CRITERIA:\n${(run.acceptance_criteria ?? []).map((c, i) => `${i + 1}. ${c}`).join("\n")}`,
      checkpoint.scratchpad ? `SCRATCHPAD:\n${checkpoint.scratchpad}` : "",
      transcript ? `TRANSCRIPT SO FAR:\n${transcript}` : "This is the first step.",
      `Steps used: ${run.step_count}/${run.max_steps}. Tokens used: ${run.tokens_used}/${run.max_tokens_budget}.`,
      "Take the next concrete action with a tool.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const model = run.model ? geminiProviderFor(run.model) : geminiModel("flash");

    let out: Awaited<ReturnType<typeof generateText>> | null = null;
    let lastErr = "";
    for (let attempt = 1; attempt <= MAX_TOOL_RETRIES; attempt++) {
      try {
        out = await generateText({
          model,
          system: SYSTEM,
          prompt,
          tools,
          toolChoice: "auto",
          abortSignal: AbortSignal.timeout(SLICE_BUDGET_MS),
        });
        break;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
        if (attempt === MAX_TOOL_RETRIES) break;
        await sleep(1500 * 2 ** (attempt - 1));
      }
    }
    if (!out) throw new Error(`model call failed after ${MAX_TOOL_RETRIES} tries: ${lastErr}`);

    const tokens = out.usage?.totalTokens ?? 0;
    const text = (out.text ?? "").trim();
    if (text) await appendEvent(runId, "thinking", { text: text.slice(0, 4000) });

    const calls = out.toolCalls ?? [];
    const signatures = [...(checkpoint.toolSignatures ?? [])];
    let finished: string | null = null;
    const newMessages = [...history];

    for (const call of calls) {
      const args = (call.input ?? {}) as Record<string, unknown>;
      const sig = signature(call.toolName, args);
      signatures.push(sig);
      const repeats = signatures.filter((s) => s === sig).length;

      // Idempotency: a retried slice must not redo a finished tool call.
      const db = agentRunsDb();
      const { data: prior } = await db
        .from("agent_events")
        .select("payload")
        .eq("run_id", runId)
        .eq("type", "tool_result")
        .contains("payload", { tool_call_id: call.toolCallId })
        .limit(1);
      const priorRow = (prior?.[0] as { payload?: ToolOutput & { tool_call_id?: string } } | undefined)?.payload;

      const seqCall = await appendEvent(runId, "tool_call", {
        tool_call_id: call.toolCallId,
        name: call.toolName,
        args,
      });
      void seqCall;

      if (priorRow) {
        await appendEvent(runId, "tool_result", {
          tool_call_id: call.toolCallId,
          name: call.toolName,
          summary: priorRow.summary,
          replayed: true,
        });
        continue;
      }

      if (repeats >= 3) {
        const corrections = (checkpoint.corrections ?? 0) + 1;
        await appendEvent(runId, "error", {
          message: `loop detected: ${call.toolName} called ${repeats}x with identical arguments`,
        });
        if (corrections >= 2) {
          await patchRun(runId, {
            status: "failed",
            error: `loop detected on ${call.toolName}`,
            checkpoint: { ...checkpoint, corrections, toolSignatures: signatures },
            lease_expires_at: new Date(0).toISOString(),
          });
          await appendEvent(runId, "done", { status: "failed" });
          return { run_id: runId, action: "failed", detail: "loop detected" };
        }
        newMessages.push({
          role: "user",
          content: `You repeated ${call.toolName} with identical arguments. Change approach or call finish.`,
        });
        continue;
      }

      let result: ToolOutput | null = null;
      let toolErr = "";
      for (let attempt = 1; attempt <= MAX_TOOL_RETRIES; attempt++) {
        try {
          result = await executeTool(runId, call.toolName, args);
          break;
        } catch (e) {
          toolErr = e instanceof Error ? e.message : String(e);
          if (attempt === MAX_TOOL_RETRIES) break;
          await sleep(800 * 2 ** (attempt - 1));
        }
      }

      if (!result) {
        await appendEvent(runId, "tool_result", {
          tool_call_id: call.toolCallId,
          name: call.toolName,
          error: toolErr,
        });
        newMessages.push({
          role: "user",
          content: `Tool ${call.toolName} failed: ${toolErr}. Try a different approach.`,
        });
        continue;
      }

      await appendEvent(runId, "tool_result", {
        tool_call_id: call.toolCallId,
        name: call.toolName,
        summary: result.summary,
        ...(call.toolName === "read_file" || call.toolName === "http_fetch" || call.toolName === "web_search"
          ? { data: result.data }
          : {}),
      });
      // The model must SEE what the tool returned, or it re-calls the same tool
      // forever. Keep a bounded slice of the payload in the transcript.
      const payload =
        result.data === undefined
          ? ""
          : `\nDATA (truncated): ${JSON.stringify(result.data).slice(0, 3000)}`;
      newMessages.push({
        role: "assistant",
        content: `${call.toolName}(${JSON.stringify(args).slice(0, 300)}) → ${result.summary}${payload}`,
      });
      if (result.finished) finished = result.summary;
    }

    const stepCount = run.step_count + 1;
    const tokensUsed = run.tokens_used + tokens;

    await patchRun(runId, {
      step_count: stepCount,
      tokens_used: tokensUsed,
      heartbeat_at: nowIso(),
      checkpoint: {
        messages: newMessages.slice(-30),
        scratchpad: checkpoint.scratchpad ?? "",
        toolSignatures: signatures.slice(-30),
        corrections: checkpoint.corrections ?? 0,
      },
    });

    // ---- finish -> verify -------------------------------------------------
    if (finished) {
      await patchRun(runId, { status: "verifying" });
      await appendEvent(runId, "status", { status: "verifying", summary: finished });

      const fresh = await getRun(runId);
      if (!fresh) throw new Error("run vanished before verification");
      const verdict = await verify(fresh);

      if (verdict.pass) {
        await patchRun(runId, { status: "completed", lease_expires_at: new Date(0).toISOString() });
        await appendEvent(runId, "status", { status: "completed" });
        await appendEvent(runId, "done", { status: "completed", summary: finished });
        return { run_id: runId, action: "completed", step: stepCount };
      }

      const attempts = fresh.verify_attempts + 1;
      await appendEvent(runId, "error", {
        message: "verification failed",
        reasons: verdict.reasons,
        attempt: attempts,
      });
      if (attempts >= MAX_VERIFY_ATTEMPTS) {
        await patchRun(runId, {
          status: "failed",
          error: `verification failed ${attempts} times: ${verdict.reasons.join("; ").slice(0, 400)}`,
          verify_attempts: attempts,
          lease_expires_at: new Date(0).toISOString(),
        });
        await appendEvent(runId, "done", { status: "failed" });
        return { run_id: runId, action: "failed", detail: "verification" };
      }
      await patchRun(runId, {
        status: "running",
        verify_attempts: attempts,
        checkpoint: {
          ...(fresh.checkpoint ?? {}),
          messages: [
            ...newMessages.slice(-28),
            { role: "user", content: `Verification failed: ${verdict.reasons.join("; ")}. Fix it.` },
          ],
        },
      });
      chain = true;
      return { run_id: runId, action: "verified", step: stepCount, next: true };
    }

    chain = stepCount < run.max_steps && tokensUsed < run.max_tokens_budget;
    return { run_id: runId, action: "stepped", step: stepCount, next: chain };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // A quota blip is not a failure. Park the run as queued with a defer time
    // so the next sweep continues it from the checkpoint instead of killing it.
    if (/429|too many requests|rate limit|quota/i.test(msg)) {
      const deferUntil = new Date(Date.now() + 90_000).toISOString();
      try {
        await patchRun(runId, {
          status: "queued",
          error: null,
          lease_expires_at: new Date(0).toISOString(),
          checkpoint: { ...(await getRun(runId).then((r) => (r?.checkpoint ?? {}) as Record<string, unknown>).catch(() => ({}))), deferUntil },
        });
        await appendEvent(runId, "status", { status: "queued", reason: "rate limited, will retry", deferUntil });
      } catch {
        /* ignore */
      }
      return { run_id: runId, action: "deferred", detail: msg.slice(0, 200) };
    }
    try {
      await appendEvent(runId, "error", { message: msg });
      await patchRun(runId, { status: "failed", error: msg.slice(0, 500) });
      await appendEvent(runId, "done", { status: "failed" });
    } catch {
      /* the error path must never mask the original failure */
    }
    return { run_id: runId, action: "failed", detail: msg };
  } finally {
    await releaseLease(runId, owner).catch(() => null);
    if (chain) void chainNext(runId);
  }
}

/**
 * Several bounded slices inside ONE live request.
 *
 * A fire-and-forget chain is not dependable on this host: the outgoing fetch is
 * killed when the handler returns, which left runs sitting at "queued" with
 * zero steps. Slices therefore run back-to-back while the caller's request is
 * still open, up to a time budget, and the lease makes that safe: a slice that
 * overruns simply expires and the watchdog picks the run up again.
 */
export async function runSliceLoop(runId: string, budgetMs = 35_000): Promise<SliceResult[]> {
  const started = Date.now();
  const results: SliceResult[] = [];
  for (let i = 0; i < 16; i++) {
    const r = await runSlice(runId);
    // "idle" is almost always another worker (often our own chain) holding the
    // lease. Waiting for it beats giving up: the previous version exited here
    // and left the run frozen mid-slice until a watchdog tick.
    if (r.action === "idle") {
      if (Date.now() - started > budgetMs) break;
      await sleep(2_500);
      continue;
    }
    results.push(r);
    const terminal = ["completed", "failed", "cancelled", "paused_budget"].includes(String(r.action));
    if (terminal) break;
    if (Date.now() - started > budgetMs) {
      chainNext(runId);
      break;
    }
  }
  return results;
}

/**
 * Low-privilege sweep credential.
 *
 * The watchdog needs *something* outside this host to tick it (there is no
 * pg_cron here). Rather than copy the service-role key into another platform,
 * the caller presents a random token whose SHA-256 is stored in the database.
 * It can only trigger step/watchdog, and deleting the row revokes it.
 */
export async function isValidSweep(raw: string): Promise<boolean> {
  if (!raw || raw.length < 20) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data } = await agentRunsDb()
    .from("durable_settings")
    .select("value")
    .eq("key", "sweep_sha256")
    .maybeSingle();
  const stored = String((data as { value?: string } | null)?.value ?? "");
  return !!stored && stored === hex;
}

/** Continue the run in a fresh request: the slice that just ended cannot wait. */
export function chainNext(runId: string, origin?: string): void {
  const base = origin ?? process.env.PUBLIC_SITE_URL ?? "https://blackwhole.online";
  void fetch(`${base}/api/agent-durable`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-durable-worker": configuredServiceRoleKey(),
    },
    body: JSON.stringify({ action: "step", runId }),
  }).catch(() => null);
}
