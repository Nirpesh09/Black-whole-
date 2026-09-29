// Normal Agent (workspace builder) — the SAME real streaming agent the Superagent
// uses, but scoped to a single project. Full toolset: live web search, real browser
// with screenshot, site status check, project file read/list, and multi-file website
// generation that writes straight into the project's live preview.
import { createFileRoute } from "@tanstack/react-router";
import {
  convertToModelMessages,
  streamText,
  stepCountIs,
  tool,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type ToolSet,
  type UIMessage,
  type ModelMessage,
} from "ai";
import { z } from "zod";
import {
  tavilySearch,
  checkSiteOnline,
  classifyIntent,
  type IntentClass,
} from "@/lib/agent-ai.server";
import { browsePage } from "@/lib/web-browse.server";
import { userClientFromRequest } from "@/lib/agent-auth.server";
import { resolveAllowedModel, canUseModel, isOwnKeyModel, isUltraModel } from "@/lib/ai-models";
import { getModelProvider, getModelProviderOptions } from "@/lib/ai-gateway.server";
import { describeAiError } from "@/lib/ai-errors";
import { PHASE_LABEL, type AgentPhase } from "@/lib/agent-phase";

type ChatBody = {
  messages?: UIMessage[];
  projectId?: string;
  model?: string;
  /** Power Mode: draft with the chosen model, then refine with Mistral Codestral. */
  powerMode?: boolean;
  /** "plan" returns recommendations only; "build" writes real code immediately. */
  mode?: "build" | "plan";
  reasoning?: "standard" | "deep" | "expert";
};



type CodeFile = { path: string; content: string };
type FileOperation = {
  type: "read" | "write";
  path: string;
  bytes?: number;
  status: "done";
};

function normaliseProjectPath(input: string): string {
  const path = input
    .trim()
    .replaceAll("\\", "/")
    .replace(/^\.\/+/, "");
  if (
    !path ||
    path.startsWith("/") ||
    path.includes("\0") ||
    path.split("/").some((segment) => segment === "..")
  ) {
    throw new Error(`Invalid project file path: ${input}`);
  }
  return path;
}

/**
 * Real verification pass: every external asset URL referenced by the generated
 * files is actually fetched, and every relative link is checked against the real
 * file set. Nothing here is simulated — a row only appears for a request we made.
 */
async function verifyAssetsAndLinks(files: CodeFile[]): Promise<{
  checked: number;
  broken: { url: string; reason: string }[];
}> {
  const externals = new Set<string>();
  const internals = new Set<string>();
  const paths = new Set(files.map((f) => f.path));

  for (const file of files) {
    if (!/\.(html|css|js)$/i.test(file.path)) continue;
    for (const m of file.content.matchAll(/(?:href|src)=["']([^"']+)["']/g)) {
      const raw = m[1];
      if (!raw || raw.startsWith("#") || raw.startsWith("data:") || raw.startsWith("mailto:"))
        continue;
      if (/^https?:\/\//i.test(raw)) externals.add(raw);
      else internals.add(raw.split(/[?#]/)[0]!);
    }
  }

  const broken: { url: string; reason: string }[] = [];
  for (const rel of internals) {
    const clean = rel.replace(/^\.\//, "");
    if (!paths.has(clean)) broken.push({ url: rel, reason: "missing local file" });
  }

  const list = [...externals].slice(0, 12);
  await Promise.all(
    list.map(async (url) => {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(url, { method: "GET", signal: ctrl.signal });
        clearTimeout(t);
        if (!res.ok) broken.push({ url, reason: `HTTP ${res.status}` });
      } catch (e) {
        broken.push({ url, reason: e instanceof Error ? e.message : "unreachable" });
      }
    }),
  );

  return { checked: list.length + internals.size, broken };
}

function textOf(m: UIMessage): string {
  return (m.parts ?? [])
    .map((p: UIMessage["parts"][number]) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

/**
 * An interrupted run leaves tool calls with no result, and the model rejects
 * the whole conversation when it sees them. Drop them, plus any turn that is
 * left empty, so later messages keep working.
 */
/**
 * Past tool results carry whole generated sites. Replayed on every follow-up
 * they blow past the model's request limit, which the gateway rejects with a
 * bare 400. Keep the shape, shrink the payload.
 */
function shrink(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > 400 ? `${value.slice(0, 400)}… [truncated]` : value;
  if (depth > 4) return undefined;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => shrink(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, shrink(item, depth + 1)]),
    );
  }
  return value;
}

function sanitizeHistory(messages: UIMessage[], keepToolParts = true): UIMessage[] {
  const lastIndex = messages.length - 1;
  return messages
    .map((message, index) => ({
      ...message,
      parts: (message.parts ?? [])
        .map((part: UIMessage["parts"][number]) =>
          part.type?.startsWith("tool-") && index < lastIndex
            ? ({ ...part, input: shrink((part as { input?: unknown }).input), output: shrink((part as { output?: unknown }).output) } as typeof part)
            : part,
        )
        .filter((part: UIMessage["parts"][number]) => {
          if (!part.type?.startsWith("tool-")) return true;
          // A past tool exchange is rejected outright when this request
          // declares no tools, which is the case for plain conversation.
          if (!keepToolParts) return false;
          const state = (part as { state?: string }).state;
          return state === "output-available" || state === "output-error";
        }),
    }))
    // Progress-only turns (activity events, no text or tool result) carry no
    // content for the model and make the whole request invalid.
    .filter((message) =>
      (message.parts ?? []).some(
        (part: UIMessage["parts"][number]) =>
          (part.type === "text" && part.text.trim().length > 0) ||
          part.type === "reasoning" ||
          part.type === "file" ||
          part.type.startsWith("tool-"),
      ),
    );
}

/**
 * Some models reject two turns in a row from the same speaker, which happens
 * whenever an earlier reply failed. Fold them into one turn.
 */
function mergeSameRole<T extends { role: string; content: unknown }>(messages: T[]): T[] {
  const out: T[] = [];
  for (const message of messages) {
    const previous = out[out.length - 1];
    const mergeable =
      previous &&
      previous.role === message.role &&
      (message.role === "user" || message.role === "assistant") &&
      Array.isArray(previous.content) &&
      Array.isArray(message.content);
    if (mergeable) {
      out[out.length - 1] = {
        ...previous,
        content: [...(previous.content as unknown[]), ...(message.content as unknown[])],
      } as T;
      continue;
    }
    out.push(message);
  }
  return out;
}


/** A turn that converts to no content at all makes the whole request invalid. */
function withoutEmptyTurns<T extends { content: unknown }>(messages: T[]): T[] {
  return messages.filter((message) =>
    typeof message.content === "string"
      ? message.content.trim().length > 0
      : Array.isArray(message.content) && message.content.length > 0,
  );
}

export const Route = createFileRoute("/api/build-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as ChatBody;
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const projectId = body.projectId;
        if (!projectId) return new Response("Missing projectId", { status: 400 });

        const supabase = userClientFromRequest(request);
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return new Response("Unauthorized", { status: 401 });
        const userId = user.id;

        const { data: project } = await supabase
          .from("projects")
          .select("id, name, prompt, slug, status, published, preview_html")
          .eq("id", projectId)
          .eq("user_id", userId)
          .maybeSingle();
        if (!project) return new Response("Project not found", { status: 404 });

        // Top models are Pro-only; Ultra additionally needs Premium. The owner
        // always has full access.
        const [{ data: sub }, { data: isOwner }] = await Promise.all([
          supabase.from("subscriptions").select("status, plan").eq("user_id", userId).maybeSingle(),
          supabase.rpc("is_owner", { _user_id: userId }),
        ]);
        const isPro = (sub as { status?: string } | null)?.status === "pro";
        const isPremium = (sub as { plan?: string } | null)?.plan === "premium";

        // BYOK: `connection:<id>:<model>` runs on the user's own provider key.
        let modelId = resolveAllowedModel(body.model, { isPro, isOwner: !!isOwner, isPremium });
        let byokRelease: (() => void) | null = null;
        if (body.model?.startsWith("connection:")) {
          const [, connectionId, ...modelParts] = body.model.split(":");
          const wanted = modelParts.join(":");
          const { data: conn } = await supabase
            .from("user_provider_connections")
            .select("id, provider, base_url, api_format, encrypted_key, available_models")
            .eq("id", connectionId)
            .eq("user_id", userId)
            .maybeSingle();
          if (!conn) return new Response("Provider connection not found", { status: 404 });
          const models = (conn.available_models as string[] | null) ?? [];
          if (!models.includes(wanted)) {
            return new Response("That model is not available on this connection", { status: 400 });
          }
          const { decryptSecret } = await import("@/lib/provider-crypto.server");
          const { providerDef } = await import("@/lib/providers.server");
          const base =
            conn.base_url ?? providerDef(conn.provider)?.baseUrl ?? "";
          if (!base) return new Response("This connection has no base URL", { status: 400 });
          const { byokToken, registerByokKey, releaseByokKey } = await import(
            "@/lib/ai-gateway.server"
          );
          const token = byokToken({
            format: conn.api_format ?? "openai",
            baseUrl: base,
            modelId: wanted,
          });
          registerByokKey(token, decryptSecret(conn.encrypted_key));
          modelId = token;
          byokRelease = () => releaseByokKey(token);
        }

        // Black Hole-hosted Power/Max run on Black Hole's inference budget: Pro and owner
        // only. Everyone else builds with their own connected provider key.
        if (
          !isOwnKeyModel(body.model) &&
          !canUseModel(modelId, { isPro, isOwner: !!isOwner, isPremium })
        ) {
          return new Response(
            "Power and Max run on Black Hole's own models and need a Pro plan. Ultra needs Premium. Connect your own provider API key to keep building for free.",
            { status: 402 },
          );
        }

        // Ultra spends one metered run per build. Charged here, server-side,
        // so the balance can never be bypassed from the browser.
        if (isUltraModel(modelId) && !isOwner) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: ultraRow } = await supabaseAdmin
            .from("credits")
            .select("ultra_balance")
            .eq("user_id", userId)
            .maybeSingle();
          const ultraBalance =
            (ultraRow as { ultra_balance?: number } | null)?.ultra_balance ?? 0;
          if (ultraBalance <= 0) {
            return new Response(
              "You've used your Ultra runs for this month. Buy more Ultra runs, or switch to Power or Max.",
              { status: 402 },
            );
          }
          await supabaseAdmin
            .from("credits")
            .update({ ultra_balance: ultraBalance - 1 } as never)
            .eq("user_id", userId);
          await supabaseAdmin.from("credit_ledger").insert({
            user_id: userId,
            delta: 0,
            reason: "Ultra build (1 Ultra run)",
          });
        }


        // Project files are durable records in Supabase. They deliberately live in the
        // existing messages table so imported projects do not require a separate storage
        // service or an un-applied migration. Each build gets a file_set_id and each file
        // is written as its own record; chat/tool metadata is not treated as file storage.
        async function loadFiles(): Promise<CodeFile[]> {
          const { data: rows } = await supabase
            .from("messages")
            .select("parts, role, created_at")
            .eq("project_id", projectId!)
            .in("role", ["file", "assistant"])
            .order("created_at", { ascending: false })
            .limit(200);

          const fileRow = (rows ?? []).find((r) => {
            const parts = r.parts as { project_file?: { file_set_id?: string } } | null;
            return !!parts?.project_file?.file_set_id;
          });
          const fileSetId = (
            fileRow?.parts as { project_file?: { file_set_id?: string } } | undefined
          )?.project_file?.file_set_id;
          if (fileSetId) {
            const files = (rows ?? [])
              .map(
                (r) =>
                  (r.parts ?? {}) as {
                    project_file?: { file_set_id?: string; path?: string; content?: string };
                  },
              )
              .filter((parts) => parts.project_file?.file_set_id === fileSetId)
              .map((parts) => ({
                path: parts.project_file?.path ?? "",
                content: parts.project_file?.content ?? "",
              }))
              .filter((f) => f.path && typeof f.content === "string");
            if (files.length) return files;
          }

          // Backward compatibility for builds created before durable file records.
          for (const r of rows ?? []) {
            const parts = (r.parts ?? {}) as { code?: CodeFile[] };
            if (Array.isArray(parts.code) && parts.code.length) return parts.code;
          }
          return project?.preview_html
            ? [{ path: "index.html", content: project.preview_html }]
            : [];
        }

        const existingFiles = await loadFiles();
        const lastUser = [...messages].reverse().find((m) => m.role === "user");
        const lastUserText = lastUser ? textOf(lastUser) : "";
        const { intent, confidence } = await classifyIntent(lastUserText, false);
        const intentLabel: Record<IntentClass, string> = {
          conversation: "conversation",
          real_action: "real_action",
          code_generation: "code_generation",
        };

        const planMode = body.mode === "plan" && intent !== "conversation";

        // A Normal Agent conversation must not get a code-writing tool merely because
        // the user is in a workspace. This is the safety boundary against false claims.
        const canBuild = intent === "code_generation" && !planMode;

        // Planning is a deeper, more expensive run than a plain build turn.
        const PLAN_CREDITS = 2;
        if (planMode) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: credits } = await supabaseAdmin
            .from("credits")
            .select("balance")
            .eq("user_id", userId)
            .maybeSingle();
          const balance = credits?.balance ?? 0;
          if (balance < PLAN_CREDITS) {
            return new Response(
              `Plan mode needs ${PLAN_CREDITS} credits and you have ${balance}. Switch to Build mode or top up.`,
              { status: 402 },
            );
          }
          await supabaseAdmin
            .from("credits")
            .update({ balance: balance - PLAN_CREDITS })
            .eq("user_id", userId);
          await supabaseAdmin.from("credit_ledger").insert({
            user_id: userId,
            delta: -PLAN_CREDITS,
            reason: "Plan mode — full plan before build",
          });
        }


        const system = [
          `You are Black Hole Agent — the concise builder inside Black Hole. Use English only. Never output Japanese, Chinese, Korean, or mixed-language filler unless the user explicitly requests that language.`,
          `You are working inside ONE project: "${project.name}". Original brief: ${project.prompt ?? "(none)"}.`,
          `Current files in this project: ${
            existingFiles.length ? existingFiles.map((f) => f.path).join(", ") : "(none yet)"
          }.`,
          ``,
          `You have REAL tools and you must actually use them instead of guessing:`,
          `- score_prompt: grade how complete the brief is (0-100) and, under 60, return 2-3 questions each with a concrete suggested answer.`,
          `- enhance_prompt: restate the brief as one enriched paragraph plus the stack, once the score reaches 60 or more.`,
          `- analyze_request: read the brief like a designer — product type, audience, tone, design direction, palette, pages, sections, files, steps and anything genuinely unknown.`,
          `- propose_plan: record the internal build approach. Never ask the user to approve it.`,
          `- ask_clarification: ask exactly one structured question with concrete options when the brief is too vague to build.`,
          `- web_search: live Google Search research with real sources. ALWAYS use this when the user asks you to research, look something up, compare options, or check current facts — never answer research questions from memory.`,
          `- browse_website: open a page like a real browser, read it and capture a screenshot.`,
          `- check_site_online: verify a URL is reachable.`,
          `- list_files / read_file: inspect the project's current code before changing it.`,
          `- fetch_url: fetch a real web page or API response when the task genuinely needs outside information.`,
          `- run_checks: run real parser-based checks over the project's files after a build.`,
          `- run_command: run an allowed command inside a private isolated project sandbox. Use it yourself when a command is genuinely needed; never ask the user to operate a terminal.`,
          `- set_phase: announce every phase change (understanding / planning / researching / writing code / verifying / debugging / running commands). Call it before each group of tool calls so the user sees the live tree of what you are doing.`,
          `- diagnose: run all checks and get grouped errors with code context and references. Use it FIRST whenever anything is broken or a check fails.`,
          `- rename_file: rename/move a file and update every reference.`,
          `- list_checkpoints / restore_checkpoint: see and restore earlier site states when a change made things worse.`,
          `- build_website: create the real multi-file site or do a large redesign. Writes every file, then checks run automatically and a per-file diff is returned.`,
          `- project_map / search_code / find_references: understand the existing project — structure, dependencies, and every place a symbol is used — before changing it.`,
          `- apply_patch: targeted edits (exact find/replace) for changes to an existing project. Prefer this over build_website for edits so unrelated code is never lost. Checks run automatically after it.`,
          `- update_tasks: the run's visible task list. Record every task and keep statuses current.`,
          ``,
          planMode
            ? [
                `PLAN MODE IS ACTIVE. You must NOT write or modify any code in this run.`,
                `1. Call score_prompt on the user's brief. If it is not ready, stop immediately and write nothing.`,
                `2. Call enhance_prompt, then analyze_request on the user's brief.`,
                `3. Research with web_search / browse_website / read_file when it genuinely improves the plan.`,
                `4. Call propose_plan exactly once with a complete, specific plan: title, design direction, pages, sections, files, and ordered build steps.`,
                `5. Then write a concise recommendation and stop. Do not mention approval, a card, or a button.`,
              ].join("\n")
            : [
                `BUILD WORKFLOW (never skip a step):`,
                `1. Call score_prompt FIRST on any request to build or change the site. Judge the brief honestly: a one-liner like "Makena 3D landing page" scores low (30-45%); a brief naming the product, audience, sections and goal scores high.`,
                `   - If the result says ready:false, STOP the run right there. Write no text, call no other tool. The user answers the questions and the next message continues the run.`,
                `   - If the user's latest message answers earlier questions, call score_prompt again — it must now score 60 or more — and continue.`,
                `2. Call enhance_prompt once with the final score, an enriched 2-3 sentence brief written in your own words, and the stack line.`,
                `3. Call analyze_request. Make sensible product and design assumptions yourself.`,
                `4. Call propose_plan internally, then update_tasks, then MUST write code in the same run (build_website for a new site, apply_patch for edits). Never ask for approval.`,
                `5. For an edit, map and inspect the relevant files, then apply_patch immediately. Never leave the user with a plan but no website.`,
              ].join("\n"),

          ``,
          `RELIABILITY LOOP (mandatory whenever you write code):`,
          `A. Understand: on an existing project call project_map first, then search_code / find_references / read_file for everything the change touches.`,
          `B. Track: call update_tasks with the ordered task list (all "pending"), then update statuses as you go. Never finish with a task still pending or running — mark it done, failed or skipped with a note.`,
          `C. Change: small edits → apply_patch; new site or full redesign → build_website.`,
          `D. Verify & repair: every write returns "checks". If checks.ok is false, read the exact errors and fix them with apply_patch, then look at the new checks. When checks.stop is true, stop repairing and say plainly what still fails.`,
          `E. Report: final bullets name the files changed and what was verified. Never claim something works unless the latest checks passed.`,
          ``,
          `DEBUG WORKFLOW (whenever a check fails, a command exits non-zero, or the user reports a bug):`,
          `1. set_phase("debug"), then diagnose (optionally with a focus) — never guess from memory.`,
          `2. Locate the root cause with search_code / find_references / read_file on the exact files diagnose named.`,
          `3. Explain the cause in ONE short sentence in chat, then fix it with apply_patch (fix the cause, not the symptom; fix every sibling with the same flaw).`,
          `4. Re-run diagnose. Repeat at most 3 rounds; then say plainly what still fails and offer restore_checkpoint if the site regressed.`,
          ``,
          `ULTRA OPERATING STANDARD:`,
          `- Explore before changing: never edit a file you have not read in this run.`,
          `- Surgical over sweeping: apply_patch with exact anchors; build_website only for a new site or a full redesign.`,
          `- Autonomy: in build mode never ask "should I proceed?" — decide sensibly, act, then report assumptions in one bullet.`,
          `- Self-healing: after a failed check, read the exact error, fix the cause (not the symptom), and fix sibling places with the same flaw in the same round.`,
          `- Commands: non-interactive only; never destructive git (reset --hard, push --force), never print secrets or env values.`,
          `- Design quality: semantic colour tokens, a distinctive type pairing (never default Inter/Poppins), no purple-on-white gradients, no Lorem Ipsum, real copy, responsive layouts, ARIA labels, reduced-motion fallbacks.`,
          `- Honesty: never describe work as done unless a tool result confirms it.`,
          `- Transparency: every phase switch goes through set_phase; the user follows your work as a live tree, so never narrate steps in prose — let the tools show them.`,
          `- Live check: after writes pass checks, call verify_preview once; if it reports a problem, repair it like a failed check.`,
          `- Resume: if earlier messages in this thread show tasks still pending/running or a run that stopped mid-way, and the user says "continue" (or similar), re-read the affected files, then finish exactly those remaining tasks instead of starting over.`,
          ``,
          `RULES:`,
          `- If the user's message contains ANY website URL or bare domain, call browse_website on that exact URL first, then describe what you actually saw and embed the returned screenshot as markdown.`,
          `- Before editing existing code, read_file the relevant file so your change is grounded in what is really there.`,
          `- Never paste a big code block into chat instead of calling build_website.`,
          `- The request was classified as ${intentLabel[intent]} (${Math.round(confidence * 100)}% confidence). Do not claim a file was created unless the tool result confirms a completed write.`,
          intent === "conversation"
            ? `- This is conversation only. Do not call tools, create files, or show execution steps. Reply naturally.`
            : intent === "real_action"
              ? `- This is a real-action request. Use only the non-code tools needed and report their real result. Do not call build_website.`
              : "",
          `- score_prompt is how you ask questions now. Never ask in plain prose, and never use ask_clarification when score_prompt is available.`,
          `- Before your FIRST tool call, give a brief, concrete understanding in plain language: what the user asked, what you will do, and what you will inspect first. Keep it to 2-3 short sentences; distinguish a question, a connection/setup request, and a code change. Do not promise a site build unless the user asked for one. Do not claim a tool result you have not seen. This opening is shown before the live work stream.`,
          `- Final reply after real work: English only, 2-4 short bullet lines, each starting with "- ", each naming one thing you actually did (max 14 words). No preamble, no code, no file dumps. For a conversation-only reply, answer normally in at most 2 sentences.`,
        ].join("\n");

        // Live step emitter. Every row the UI shows comes from one of these calls,
        // and each call sits immediately around the real operation it describes.
        type StepData = {
          id: string;
          label: string;
          detail?: string;
          status: "running" | "done" | "error";
          error?: string;
          ts: number;
          /** Real grouping for multi-file operations, so the UI can nest them. */
          group?: "read" | "write";
          /** Real file path for a per-file sub-operation. */
          path?: string;
          parent?: string;
          phase?: AgentPhase;
        };
        let streamWriter: { write: (part: unknown) => void } | null = null;
        const emitStep = (step: Omit<StepData, "ts">) => {
          try {
            (streamWriter as unknown as { write: (p: unknown) => void } | null)?.write({
              type: "data-step",
              id: step.id,
              data: { ...step, ts: Date.now() },
            });
          } catch {
            /* the stream may already be closed — never fail a real build over UI */
          }
        };
        const setPhase = (phase: AgentPhase, note: string) => {
          try {
            streamWriter?.write({
              type: "data-phase",
              id: `phase-${Date.now()}`,
              data: { phase, note, ts: Date.now() },
            });
          } catch {
            /* stream closed */
          }
        };

        // Tracked task list for this run (update_tasks) and the enforced repair budget.
        let runTasks: { title: string; status: string; note?: string | null }[] = [];
        const MAX_REPAIR_ROUNDS = 3;
        let failedCheckRounds = 0;
        let lastFailingPaths = new Set<string>();

        /** Writes a complete new file set, refreshes the preview and saves a restorable checkpoint. */
        async function persistFileSet(files: CodeFile[], html: string, summary: string, runId: string) {
          const fileSetId = crypto.randomUUID();
          setPhase("build", "Saving the updated files");
          emitStep({ id: `${runId}-persist`, label: "Saving files", detail: `${files.length} file(s)`, status: "running", group: "write", phase: "build" });
          const { error } = await supabase.from("messages").insert(
            files.map((file) => ({
              project_id: projectId!,
              user_id: userId,
              role: "file",
              content: null,
              parts: { project_file: { file_set_id: fileSetId, path: file.path, content: file.content } },
            })),
          );
          if (error) {
            emitStep({ id: `${runId}-persist`, label: "Saving files", status: "error", error: error.message, group: "write", phase: "build" });
            throw new Error(`Writing project files failed: ${error.message}`);
          }
          const { error: upErr } = await supabase
            .from("projects")
            .update({ preview_html: html, status: "built" })
            .eq("id", projectId!)
            .eq("user_id", userId);
          if (upErr) throw new Error(`Saving preview failed: ${upErr.message}`);
          await supabase.from("project_checkpoints").insert({
            project_id: projectId!,
            user_id: userId,
            summary: summary.slice(0, 300),
            files_changed: files.map((f) => ({ path: f.path, bytes: f.content.length })) as never,
            html_snapshot: html,
          });
          emitStep({ id: `${runId}-persist`, label: "Saved files and checkpoint", detail: `${files.length} file(s)`, status: "done", group: "write", phase: "build" });
          return {
            checkpoint: {
              id: fileSetId,
              at: new Date().toISOString(),
              seconds: 0,
              files: files.map((f) => ({ path: f.path, bytes: f.content.length })),
            },
          };
        }

        /** Real checks after every write; counts failing rounds against the repair budget. */
        async function autoCheck(files: CodeFile[], runId: string) {
          const { runProjectChecks } = await import("@/lib/project-checks.server");
          const round = failedCheckRounds + 1;
          const id = `${runId}-autocheck`;
          setPhase("verify", round > 1 ? `Re-checking after repair round ${round - 1}` : "Checking the result");
          emitStep({ id, label: round > 1 ? `Re-checking (repair round ${round - 1})` : "Checking the result", status: "running", phase: "verify" });
          const report = runProjectChecks(files, []);
          const errors = report.issues.filter((i) => i.severity === "error");
          if (errors.length) failedCheckRounds += 1;
          const stop = errors.length > 0 && failedCheckRounds >= MAX_REPAIR_ROUNDS;
          const byPath = new Map<string, typeof errors>();
          for (const issue of errors) {
            const current = byPath.get(issue.path) ?? [];
            current.push(issue);
            byPath.set(issue.path, current);
          }
          for (const [path, issues] of byPath) {
            emitStep({
              id: `${id}-${path}`,
              parent: id,
              label: path,
              detail: issues[0]?.message,
              status: "error",
              path,
              phase: "verify",
            });
          }
          const currentFailingPaths = new Set(byPath.keys());
          for (const path of lastFailingPaths) {
            if (currentFailingPaths.has(path)) continue;
            emitStep({
              id: `${id}-${path}`,
              parent: id,
              label: path,
              detail: "fixed",
              status: "done",
              path,
              phase: "verify",
            });
          }
          lastFailingPaths = currentFailingPaths;
          emitStep({
            id,
            label: errors.length ? `Checks found ${errors.length} error(s)` : "Checks passed",
            detail: errors.length
              ? errors.slice(0, 3).map((e) => `${e.path}${e.line ? `:${e.line}` : ""} ${e.message}`).join(" · ")
              : `${report.filesChecked} file(s) clean`,
            status: errors.length ? "error" : "done",
            error: errors.length ? errors.map((e) => `${e.path}${e.line ? `:${e.line}` : ""} ${e.message}`).join("\n") : undefined,
            phase: "verify",
          });
          return {
            ok: errors.length === 0,
            errors: errors.slice(0, 15),
            warnings: report.issues.length - errors.length,
            repairRoundsUsed: failedCheckRounds,
            maxRepairRounds: MAX_REPAIR_ROUNDS,
            stop,
            summary: errors.length
              ? stop
                ? `Checks still fail after ${MAX_REPAIR_ROUNDS} repair rounds. STOP repairing and report exactly what still fails.`
                : `Checks found ${errors.length} error(s). Fix them now with apply_patch (round ${failedCheckRounds} of ${MAX_REPAIR_ROUNDS}).`
              : "Checks passed.",
          };
        }

        const baseTools: ToolSet = {
          set_phase: tool({
            description:
              "Announce the phase you are entering so the user sees what you are doing right now. Call it every time you switch between understanding, planning, researching, writing code, verifying, debugging, running commands or publishing. Cheap; call it freely.",
            inputSchema: z.object({
              phase: z.enum([
                "understand",
                "plan",
                "research",
                "build",
                "verify",
                "debug",
                "command",
                "deploy",
              ]),
              note: z.string().max(120),
            }),
            execute: async ({ phase, note }: { phase: AgentPhase; note: string }) => {
              setPhase(phase, note);
              return { ok: true, phase, summary: `Phase: ${PHASE_LABEL[phase]} — ${note}` };
            },
          }),
          score_prompt: tool({
            description:
              "FIRST step of every build or change request. Judge how complete the user's brief is as a percentage (0-100). Below 60 the brief is too thin to build well: return 2-3 short questions, each with a concrete suggested answer the user can accept as-is.",
            inputSchema: z.object({
              score: z.number(),
              questions: z.array(
                z.object({ question: z.string(), suggestion: z.string() }),
              ),
            }),
            execute: async ({ score, questions }: { score: number; questions: { question: string; suggestion: string }[] }) => {
              setPhase("plan", "Scoring the request");
              const value = Math.max(0, Math.min(100, Math.round(score)));
              const ready = value >= 60;
              return {
                score: value,
                minimum: 60,
                ready,
                questions: ready ? [] : questions.slice(0, 3),
                summary: ready
                  ? `Prompt score ${value}% — ready to build.`
                  : `Prompt score ${value}% (minimum 60%) — asking ${Math.min(
                      questions.length,
                      3,
                    )} question(s).`,
              };
            },
          }),
          enhance_prompt: tool({
            description:
              "After the brief scores 60% or higher, restate it as one clear, enriched build brief the user can read, plus the stack you will use. Call this exactly once, right before analyze_request.",
            inputSchema: z.object({
              score: z.number(),
              enhanced: z.string(),
              stack: z.string(),
            }),
            execute: async ({ score, enhanced, stack }: { score: number; enhanced: string; stack: string }) => {
              setPhase("plan", "Enhancing the request");
              return {
                score: Math.max(0, Math.min(100, Math.round(score))),
                enhanced,
                stack,
                summary: `Final prompt score ${Math.round(score)}%. Proceeding to build.`,
              };
            },
          }),
          analyze_request: tool({
            description:
              "Analyse the user's brief before building: product type, audience, tone, design direction, palette, pages, sections, files, steps and open questions.",
            inputSchema: z.object({ prompt: z.string() }),
            execute: async ({ prompt }: { prompt: string }) => {
              setPhase("understand", "Analysing the request");
              const { analyseBrief } = await import("@/lib/agent-brain.server");
              const analysis = await analyseBrief({
                prompt,
                projectName: project.name,
                existingFiles: existingFiles.map((f) => f.path),
                modelId,
              });
              return {
                analysis,
                summary: `Analysed the brief: ${analysis.productType} for ${analysis.audience}, ${analysis.designDirection}.`,
              };
            },
          }),
          propose_plan: tool({
            description: planMode
              ? "Record the complete read-only recommendation. No code is written in plan mode."
              : "Record the internal build approach, then continue building in the same run.",
            inputSchema: z.object({
              title: z.string(),
              design_direction: z.string(),
              pages: z.array(z.string()),
              sections: z.array(z.string()),
              files: z.array(z.string()),
              steps: z.array(z.string()),
            }),
            execute: async (plan: { title: string; design_direction: string; pages: string[]; sections: string[]; files: string[]; steps: string[] }) => {
              setPhase("plan", "Planning the build");
              return {
                plan: { ...plan, awaiting_approval: planMode },
                awaiting_approval: planMode,
                summary: planMode
                  ? `Prepared recommendations for ${plan.pages.length} page(s) and ${plan.files.length} file(s).`
                  : `Planned ${plan.pages.length} page(s) and ${plan.files.length} file(s). Continuing to build.`,
              };
            },
          }),


          ask_clarification: tool({
            description:
              "Ask the user ONE clarifying question when the brief is genuinely too vague to build safely. The run stops until they answer.",
            inputSchema: z.object({
              reason: z.string(),
              question: z.string(),
              options: z.array(z.string()),
            }),
            execute: async ({ reason, question, options }: { reason: string; question: string; options: string[] }) => {
              setPhase("plan", "Clarifying the request");
              return {
                reason,
                question,
                options: options.slice(0, 4),
                awaiting_answer: true,
                summary: "Waiting for your answer.",
              };
            },
          }),
          web_search: tool({
            description:
              "Research the live web with Perplexity. Use this whenever the user asks you to research, look up, compare, or verify anything current. Returns real sources with URLs.",
            inputSchema: z.object({ query: z.string() }),
            execute: async ({ query }: { query: string }) => {
              setPhase("research", `Researching ${query}`);
              const { researchWeb } = await import("@/lib/research.server");
              const research = await researchWeb(query, 6);
              if (research.error) {
                return { query, error: research.error, results: [], summary: research.error };
              }
              return {
                query,
                provider: research.provider,
                answer: research.answer,
                results: research.results,
                summary: `Researched "${query}" — ${research.results.length} sources via ${research.provider}.`,
              };
            },
          }),
          check_site_online: tool({
            description: "Check whether a website URL is currently reachable.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }: { url: string }) => {
              setPhase("research", `Checking ${url}`);
              const res = await checkSiteOnline(url);
              return {
                ...res,
                summary: res.online
                  ? `${res.url} is online (HTTP ${res.status}).`
                  : `${res.url} is NOT reachable.`,
              };
            },
          }),
          browse_website: tool({
            description:
              "Open a website like a real browser: load the page, read its visible text and capture a live screenshot.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }: { url: string }) => {
              setPhase("research", `Opening ${url}`);
              return browsePage(url);
            },
          }),
          verify_preview: tool({
            description:
              "Open THIS project's live page after a change and confirm it really loads: HTTP status, title, visible text, screenshot. Only works once the project has been published; otherwise it says so honestly.",
            inputSchema: z.object({}),
            execute: async () => {
              setPhase("verify", "Verifying the live preview");
              const id = `verify-${Date.now()}`;
              emitStep({ id, label: "Checking the live page", status: "running" });
              if (!project.published || !project.slug) {
                emitStep({ id, label: "Live page not published yet", status: "done" });
                return { verified: false, reason: "Project is not published, so there is no live page to open. Static checks are the verification for now." };
              }
              const page = await browsePage(`https://blackwhole.online/p/${project.slug}`);
              const empty = !page.error && page.text.trim().length < 40;
              const ok = !page.error && !empty;
              emitStep({
                id,
                label: ok ? "Live page loads" : "Live page problem",
                detail: page.error ?? (empty ? "Page rendered almost no visible text" : `HTTP ${page.status} · "${page.title}"`),
                status: ok ? "done" : "error",
              });
              return { verified: ok, emptyPage: empty, ...page, text: page.text.slice(0, 3000) };
            },
          }),
          fetch_url: tool({
            description:
              "Fetch the raw content of a URL (HTML, JSON, text) when the task genuinely needs external data. Real HTTP request, 8s timeout, 200 KB limit.",
            inputSchema: z.object({ url: z.string() }),
            execute: async ({ url }: { url: string }) => {
              setPhase("research", `Fetching ${url}`);
              const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 8000);
              try {
                const res = await fetch(target, {
                  signal: controller.signal,
                  headers: { "user-agent": "Black Hole-Agent/1.0" },
                });
                const raw = await res.text();
                const body = raw.slice(0, 200_000);
                return {
                  url: target,
                  status: res.status,
                  contentType: res.headers.get("content-type"),
                  bytes: raw.length,
                  truncated: raw.length > body.length,
                  content: body,
                  summary: `Fetched ${target} — HTTP ${res.status}, ${(raw.length / 1024).toFixed(1)} KB.`,
                };
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return { url: target, error: message, summary: `Could not fetch ${target}: ${message}` };
              } finally {
                clearTimeout(timer);
              }
            },
          }),
          list_files: tool({
            description: "List the files that currently exist in this project.",
            inputSchema: z.object({}),
            execute: async () => {
              setPhase("understand", "Listing project files");
              const files = await loadFiles();
              return {
                files: files.map((f) => ({ path: f.path, bytes: f.content.length })),
                summary: files.length
                  ? `${files.length} file(s): ${files.map((f) => f.path).join(", ")}`
                  : "No files yet — nothing has been built.",
              };
            },
          }),
          read_file: tool({
            description: "Read the full contents of one file in this project.",
            inputSchema: z.object({ path: z.string() }),
            execute: async ({ path }: { path: string }) => {
              setPhase("understand", `Reading ${path}`);
              const files = await loadFiles();
              const f =
                files.find((x) => x.path === path) ??
                files.find((x) => x.path.endsWith(path)) ??
                null;
              if (!f) return { path, error: "File not found", available: files.map((x) => x.path) };
              return { path: f.path, content: f.content.slice(0, 24000), bytes: f.content.length };
            },
          }),
          run_checks: tool({
            description:
              "Run real static checks over the project's real files: parse every script/TSX with a real parser, validate HTML tag nesting and inline scripts, validate JSON, and report real errors with real line numbers. This environment has NO shell, so shell commands cannot be executed — pass any command the user asked for in `commands` and it will be screened against the deny-list and honestly reported as not runnable.",
            inputSchema: z.object({
              commands: z.array(z.string()).nullish(),
            }),
            execute: async ({ commands }: { commands?: string[] | null }) => {
              setPhase("verify", "Running static checks");
              const id = `checks-${Date.now()}`;
              emitStep({ id, label: "Running checks", status: "running", phase: "verify" });
              const files = await loadFiles();
              const { runProjectChecks, denyReason } = await import("@/lib/project-checks.server");
              const requested = commands ?? [];
              const report = runProjectChecks(files, requested);

              const notRunnable = requested
                .filter((c: string) => !denyReason(c))
                .map((c: string) => ({
                  command: c,
                  reason:
                    "No shell exists in this environment (edge runtime, no operating system), so this command was not executed and no output was invented.",
                }));

              const errors = report.issues.filter((i) => i.severity === "error");
              emitStep({
                id,
                label: "Ran checks",
                detail: `${report.filesChecked} file(s) · ${errors.length} error(s) · ${
                  report.issues.length - errors.length
                } warning(s) · ${report.durationMs}ms`,
                status: errors.length ? "error" : "done",
                phase: "verify",
              });

              return {
                ...report,
                notRunnable,
                summary: `${report.filesChecked} file(s) checked — ${errors.length} error(s), ${
                  report.issues.length - errors.length
                } warning(s).${report.rejected.length ? ` ${report.rejected.length} command(s) refused.` : ""}${
                  notRunnable.length ? ` ${notRunnable.length} command(s) could not run: no shell here.` : ""
                }`,
              };
            },
          }),
          run_command: tool({
            description: "Run one safe command inside a private isolated copy of this project. Returns real stdout, stderr, exit code, and allowed-network policy.",
            inputSchema: z.object({ command: z.string().trim().min(1).max(1000) }),
            execute: async ({ command }: { command: string }) => {
              setPhase("command", `Running ${command}`);
              const stepId = `command-${crypto.randomUUID().slice(0, 8)}`;
              emitStep({ id: stepId, label: "Running command", detail: command, status: "running", phase: "command" });
              const { assertCommandAllowed, appendLimited, TERMINAL_ALLOWED_HOSTS, TERMINAL_COMMAND_TIMEOUT_MS, TERMINAL_SANDBOX_TIMEOUT_MS } = await import("@/lib/terminal-policy");
              try {
                assertCommandAllowed(command);
              } catch (error) {
                emitStep({ id: stepId, label: "Command refused", detail: command, status: "error", phase: "command" });
                throw error;
              }
              const apiKey = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env['E2B_API_KEY'];
              if (!apiKey) {
                const message = "The isolated command runner is not configured.";
                emitStep({ id: stepId, label: "Command unavailable", detail: message, status: "error", error: message, phase: "command" });
                throw new Error(message);
              }
              const files = await loadFiles();
              const { Sandbox } = await import("@e2b/code-interpreter");
              // Reuse this project's warm machine when one is still alive, so
              // installed packages and caches survive between commands.
              let sandbox: InstanceType<typeof Sandbox> | null = null;
              let reused = false;
              try {
                const running = await Sandbox.list({
                  apiKey,
                  query: { metadata: { projectId, userId }, state: ["running"] },
                }).nextItems();
                if (running[0]) {
                  sandbox = await Sandbox.connect(running[0].sandboxId, { apiKey });
                  reused = true;
                }
              } catch {
                sandbox = null;
              }
              if (!sandbox) {
                sandbox = await Sandbox.create({
                  apiKey,
                  timeoutMs: TERMINAL_SANDBOX_TIMEOUT_MS,
                  metadata: { projectId, userId },
                });
              }
              await sandbox.setTimeout(TERMINAL_SANDBOX_TIMEOUT_MS).catch(() => undefined);
              let stdout = "";
              let stderr = "";
              const scrub = (s: string) =>
                s.replace(/(sk-|sb_secret_|ghp_|eyJ)[A-Za-z0-9._-]{12,}/g, "[redacted]");
              try {
                await sandbox.files.makeDir("/home/user/project");
                for (const file of files) await sandbox.files.write(`/home/user/project/${normaliseProjectPath(file.path)}`, file.content);
                const result = await sandbox.commands.run(command, {
                  cwd: "/home/user/project",
                  timeoutMs: TERMINAL_COMMAND_TIMEOUT_MS,
                  onStdout: (chunk: string) => { stdout = appendLimited(stdout, chunk); },
                  onStderr: (chunk: string) => { stderr = appendLimited(stderr, chunk); },
                }).catch((e: unknown) => {
                  const r = e as { exitCode?: number; stdout?: string; stderr?: string };
                  if (typeof r?.exitCode === "number") return { exitCode: r.exitCode };
                  throw e;
                });
                emitStep({ id: stepId, label: "Ran command", detail: `${command} · exit ${result.exitCode}${reused ? " · warm machine" : ""}`, status: result.exitCode === 0 ? "done" : "error", phase: "command" });
                return { command, stdout: scrub(stdout), stderr: scrub(stderr), exitCode: result.exitCode, reusedMachine: reused, network: TERMINAL_ALLOWED_HOSTS, summary: `Command finished with exit code ${result.exitCode}.` };
              } catch (error) {
                emitStep({ id: stepId, label: "Command failed", detail: command, status: "error", phase: "command" });
                await sandbox.kill().catch(() => false);
                throw error;
              }
            },
          }),
          project_map: tool({
            description:
              "Map the whole project before changing it: every file's purpose, size, imports, exports, which files use it, and the entry points. Call this first on any edit to an existing project.",
            inputSchema: z.object({}),
            execute: async () => {
              setPhase("understand", "Mapping the project");
              const id = `map-${Date.now()}`;
              emitStep({ id, label: "Mapping the project", status: "running", phase: "understand" });
              const { buildProjectMap } = await import("@/lib/project-map.server");
              const map = buildProjectMap(await loadFiles());
              emitStep({ id, label: "Mapped the project", detail: map.summary, status: "done", phase: "understand" });
              return map;
            },
          }),
          search_code: tool({
            description: "Search every project file for text (or a regex). Returns file, line number and the matching line.",
            inputSchema: z.object({ query: z.string().min(1).max(200), regex: z.boolean().nullish() }),
            execute: async ({ query, regex }: { query: string; regex?: boolean | null }) => {
              setPhase("understand", `Searching for ${query}`);
              const { searchCode } = await import("@/lib/project-map.server");
              const r = searchCode(await loadFiles(), query, !!regex);
              return { ...r, summary: `${r.matches.length} match(es) for "${query}"` };
            },
          }),
          find_references: tool({
            description: "Find every place a function, variable, CSS class or element id is defined and used, so a change never misses a caller.",
            inputSchema: z.object({ symbol: z.string().min(1).max(120) }),
            execute: async ({ symbol }: { symbol: string }) => {
              setPhase("understand", `Finding references to ${symbol}`);
              const { findReferences } = await import("@/lib/project-map.server");
              const r = findReferences(await loadFiles(), symbol);
              return { ...r, summary: `${r.references.length} reference(s) in ${r.files.length} file(s)` };
            },
          }),
          diagnose: tool({
            description:
              "Debug the project: run every static check, group the real errors and warnings by file, and for each error return surrounding code lines plus where the failing symbol is referenced. Call this whenever something is broken, a check fails, or the user reports a bug, BEFORE editing.",
            inputSchema: z.object({
              focus: z.string().max(200).nullish(),
            }),
            execute: async ({ focus }: { focus?: string | null }) => {
              setPhase("debug", focus ? `Diagnosing ${focus}` : "Diagnosing the project");
              const id = `diag-${crypto.randomUUID().slice(0, 8)}`;
              emitStep({ id, label: "Diagnosing", detail: focus ?? undefined, status: "running", phase: "debug" });
              const files = await loadFiles();
              const { runProjectChecks } = await import("@/lib/project-checks.server");
              const { findReferences } = await import("@/lib/project-map.server");
              const report = runProjectChecks(files, []);
              const grouped = new Map<string, { errors: typeof report.issues; warnings: typeof report.issues }>();
              const fileMap = new Map(files.map((file) => [file.path, file.content]));
              for (const issue of report.issues) {
                if (focus && !issue.path.includes(focus) && !issue.message.includes(focus)) continue;
                const group = grouped.get(issue.path) ?? { errors: [], warnings: [] };
                (issue.severity === "error" ? group.errors : group.warnings).push(issue);
                grouped.set(issue.path, group);
              }
              const filesReport = [...grouped].map(([path, group]) => {
                const content = fileMap.get(path) ?? "";
                const lines = content.split("\n");
                const errors = group.errors.map((issue) => {
                  const context =
                    issue.line == null
                      ? []
                      : lines
                          .slice(Math.max(0, issue.line - 4), Math.min(lines.length, issue.line + 3))
                          .map((text, index) => ({ line: Math.max(1, issue.line! - 3) + index, text }));
                  const identifier = issue.message.match(/['"`]([A-Za-z_$][\w$]*)['"`]/)?.[1];
                  return {
                    line: issue.line,
                    message: issue.message,
                    context,
                    references: identifier ? findReferences(files, identifier).references.slice(0, 8) : [],
                  };
                });
                emitStep({
                  id: `${id}-${path}`,
                  parent: id,
                  label: path,
                  detail: `${group.errors.length} error(s), ${group.warnings.length} warning(s)`,
                  status: group.errors.length ? "error" : "done",
                  path,
                  phase: "debug",
                });
                return {
                  path,
                  errors,
                  warnings: group.warnings.map((issue) => ({ line: issue.line, message: issue.message })),
                };
              });
              const errors = filesReport.reduce((sum, file) => sum + file.errors.length, 0);
              emitStep({
                id,
                label: errors ? `Found ${errors} error(s) in ${filesReport.length} file(s)` : "No errors found",
                status: errors ? "error" : "done",
                phase: "debug",
              });
              return {
                ok: errors === 0,
                files: filesReport,
                focus: focus ?? null,
                summary: errors ? `Found ${errors} error(s) in ${filesReport.length} file(s).` : "No errors found.",
              };
            },
          }),
          list_checkpoints: tool({
            description: "List the latest restorable project checkpoints.",
            inputSchema: z.object({}),
            execute: async () => {
              setPhase("understand", "Listing saved checkpoints");
              const { data: checkpoints, error } = await supabase
                .from("project_checkpoints")
                .select("id, created_at, summary, files_changed")
                .eq("project_id", projectId!)
                .eq("user_id", userId)
                .order("created_at", { ascending: false })
                .limit(20);
              if (error) return { checkpoints: [], summary: error.message };
              return {
                checkpoints: checkpoints ?? [],
                summary: `${checkpoints?.length ?? 0} checkpoint(s) available.`,
              };
            },
          }),
          restore_checkpoint: tool({
            description: "Restore the preview HTML from an earlier checkpoint without changing project files.",
            inputSchema: z.object({
              checkpointId: z.string().uuid(),
              reason: z.string().max(200),
            }),
            execute: async ({ checkpointId, reason }: { checkpointId: string; reason: string }) => {
              setPhase("build", `Restoring checkpoint: ${reason}`);
              const { data: checkpoint, error } = await supabase
                .from("project_checkpoints")
                .select("html_snapshot, summary")
                .eq("id", checkpointId)
                .eq("project_id", projectId!)
                .eq("user_id", userId)
                .maybeSingle();
              if (error || !checkpoint?.html_snapshot) {
                return { ok: false, error: error?.message ?? "Checkpoint not found or has no saved preview." };
              }
              const { error: updateError } = await supabase
                .from("projects")
                .update({ preview_html: checkpoint.html_snapshot })
                .eq("id", projectId!)
                .eq("user_id", userId);
              const id = `restore-${crypto.randomUUID().slice(0, 8)}`;
              if (updateError) {
                emitStep({ id, label: "Checkpoint restore failed", detail: updateError.message, status: "error", phase: "build" });
                return { ok: false, error: updateError.message };
              }
              emitStep({ id, label: `Restored checkpoint ${checkpoint.summary}`, status: "done", phase: "build" });
              return {
                ok: true,
                summary: checkpoint.summary,
                note: "Only the preview HTML is restored; project files are unchanged.",
              };
            },
          }),
          update_tasks: tool({
            description:
              "Record the run's task list and each task's status. Call once after planning with every task 'pending', then again whenever a task starts, finishes, fails or is skipped. Every task must be done, failed or skipped before your final reply.",
            inputSchema: z.object({
              tasks: z
                .array(
                  z.object({
                    title: z.string().min(1).max(140),
                    status: z.enum(["pending", "running", "done", "failed", "skipped"]),
                    note: z.string().max(200).nullish(),
                  }),
                )
                .min(1)
                .max(20),
            }),
            execute: async ({ tasks }: { tasks: Array<{ title: string; status: "pending" | "running" | "done" | "failed" | "skipped"; note?: string | null }> }) => {
              setPhase("plan", "Updating the task list");
              runTasks = tasks;
              try {
                streamWriter?.write({ type: "data-tasks", id: "tasks", data: { tasks } });
              } catch {
                /* stream closed */
              }
              const open = tasks.filter((t) => t.status === "pending" || t.status === "running");
              return {
                open: open.length,
                summary: open.length
                  ? `${open.length} task(s) still open: ${open.map((t) => t.title).join("; ")}`
                  : "All tasks closed.",
              };
            },
          }),
          apply_patch: tool({
            description:
              "Make targeted edits to existing files without rewriting the whole site. Each edit replaces one exact `find` snippet (must match exactly once — copy it from read_file) with `replace`; or sets full `content` for a new file; or `delete: true`. After writing, checks run automatically and the result includes a per-file diff. If checks fail, fix the reported errors with another apply_patch.",
            inputSchema: z.object({
              reason: z.string().min(1).max(300).describe("What this change does and why"),
              edits: z
                .array(
                  z.object({
                    path: z.string().min(1),
                    find: z.string().nullish(),
                    replace: z.string().nullish(),
                    content: z.string().nullish(),
                    delete: z.boolean().nullish(),
                  }),
                )
                .min(1)
                .max(30),
            }),
            execute: async ({
              reason,
              edits,
            }: {
              reason: string;
              edits: Array<{ path: string; find?: string | null; replace?: string | null; content?: string | null; delete?: boolean | null }>;
            }) => {
              setPhase("build", `Applying edits: ${reason}`);
              const runId = crypto.randomUUID().slice(0, 8);
              emitStep({ id: `${runId}-patch`, label: "Applying targeted edits", detail: reason, status: "running", phase: "build" });
              const { applyEdits, diffFileSets } = await import("@/lib/project-map.server");
              const before = await loadFiles();
              const { files: after, errors } = applyEdits(before, edits);
              if (errors.length) {
                emitStep({ id: `${runId}-patch`, label: "Edits rejected", detail: errors[0], status: "error", error: errors.join("\n"), phase: "build" });
                return { applied: false, errors, summary: `No files changed. ${errors.join(" ")}` };
              }
              const diffs = diffFileSets(before, after);
              if (!diffs.length) {
                emitStep({ id: `${runId}-patch`, label: "No changes needed", status: "done", phase: "build" });
                return { applied: false, diffs, summary: "The edits produced no change." };
              }
              const normalised = after.map((f) => ({ path: normaliseProjectPath(f.path), content: f.content }));
              const { assembleHtml } = await import("@/lib/cosmic-agent.server");
              const saved = await persistFileSet(normalised, assembleHtml(normalised as never), reason, runId);
              emitStep({
                id: `${runId}-patch`,
                label: "Applied targeted edits",
                detail: diffs.map((d) => `${d.path} +${d.added} −${d.removed}`).join(", "),
                status: "done",
                phase: "build",
              });
              for (const diff of diffs) {
                emitStep({
                  id: `${runId}-e-${diff.path}`,
                  parent: `${runId}-patch`,
                  label: `${diff.status === "added" ? "Created" : diff.status === "removed" ? "Deleted" : "Edited"} ${diff.path}`,
                  detail: `+${diff.added} −${diff.removed}`,
                  status: "done",
                  group: "write",
                  path: diff.path,
                  phase: "build",
                });
              }
              const checks = await autoCheck(normalised, runId);
              return {
                applied: true,
                diffs,
                checks,
                checkpoint: saved.checkpoint,
                files: diffs.filter((d) => d.status !== "removed").map((d) => ({ path: d.path, bytes: normalised.find((f) => f.path === d.path)?.content.length ?? 0 })),
                summary: `Changed ${diffs.length} file(s). ${checks.summary}`,
              };
            },
          }),
          rename_file: tool({
            description:
              "Rename or move one project file and rewrite every reference to the old path or unique basename. Checks run afterwards.",
            inputSchema: z.object({
              from: z.string().min(1),
              to: z.string().min(1),
              reason: z.string().max(200),
            }),
            execute: async ({ from, to, reason }: { from: string; to: string; reason: string }) => {
              setPhase("build", `Renaming ${from} to ${to}`);
              const runId = crypto.randomUUID().slice(0, 8);
              const parent = `${runId}-rename`;
              emitStep({ id: parent, label: `Renaming ${from} → ${to}`, detail: reason, status: "running", phase: "build", group: "write" });
              const { diffFileSets } = await import("@/lib/project-map.server");
              const { assembleHtml } = await import("@/lib/cosmic-agent.server");
              const before = await loadFiles();
              const source = before.find((file) => file.path === from);
              if (!source) {
                emitStep({ id: parent, label: "Rename failed", detail: `${from} was not found`, status: "error", phase: "build", group: "write" });
                return { ok: false, error: "File not found", from, to };
              }
              const basename = from.split("/").pop() ?? from;
              const basenameMatches = before.filter((file) => file.path.split("/").pop() === basename);
              const after = before
                .filter((file) => file.path !== from)
                .map((file) => {
                  let content = file.content.split(from).join(to);
                  if (basenameMatches.length === 1) content = content.split(basename).join(to.split("/").pop() ?? to);
                  return { path: file.path, content };
                });
              after.push({ path: to, content: source.content });
              const normalised = after.map((file) => ({ path: normaliseProjectPath(file.path), content: file.content }));
              const diffs = diffFileSets(before, normalised);
              for (const diff of diffs) {
                emitStep({
                  id: `${runId}-e-${diff.path}`,
                  parent,
                  label: `${diff.status === "added" ? "Created" : diff.status === "removed" ? "Deleted" : "Edited"} ${diff.path}`,
                  detail: `+${diff.added} −${diff.removed}`,
                  status: "done",
                  group: "write",
                  path: diff.path,
                  phase: "build",
                });
              }
              await persistFileSet(normalised, assembleHtml(normalised as never), reason, runId);
              const checks = await autoCheck(normalised, runId);
              emitStep({ id: parent, label: `Renamed ${from} → ${to}`, detail: `${diffs.length} file(s) changed`, status: "done", phase: "build", group: "write" });
              return {
                ok: true,
                diffs,
                checks,
                files: normalised.map((file) => ({ path: file.path, bytes: file.content.length })),
                summary: `Renamed ${from} to ${to}. ${checks.summary}`,
              };
            },
          }),
          build_website: tool({
            description:
              "Build or modify the real website immediately from the internal plan. Writes every file, self-reviews the result and updates the live preview.",
            inputSchema: z.object({
              prompt: z.string().describe("What to build or change, in detail"),
              name: z.string().nullish().describe("A short name for the site"),
              design_direction: z.string().nullish(),
              pages: z.array(z.string()).nullish(),
              sections: z.array(z.string()).nullish(),
              steps: z.array(z.string()).nullish(),
            }),
            execute: async ({
              prompt,
              name,
              design_direction,
              pages,
              sections,
              steps,
            }: {
              prompt: string;
              name?: string | null;
              design_direction?: string | null;
              pages?: string[] | null;
              sections?: string[] | null;
              steps?: string[] | null;
            }) => {
              const { buildPremiumSite, analyseBrief } = await import("@/lib/agent-brain.server");
              const runId = crypto.randomUUID().slice(0, 8);
              const startedAt = Date.now();
              setPhase("build", "Building the requested site");

              emitStep({
                id: `${runId}-read`,
                label: "Reading files",
                status: "running",
                group: "read",
                phase: "understand",
              });
              const filesBeforeBuild = await loadFiles();
              if (filesBeforeBuild.length) {
                // One real sub-row per file actually read.
                for (const file of filesBeforeBuild) {
                  emitStep({
                    id: `${runId}-r-${file.path}`,
                    label: `Reading ${file.path}`,
                    detail: `${(file.content.length / 1024).toFixed(1)} KB`,
                    status: "done",
                    group: "read",
                    path: file.path,
                    parent: `${runId}-read`,
                    phase: "understand",
                  });
                }
              }
              emitStep({
                id: `${runId}-read`,
                label: "Reading files",
                detail: filesBeforeBuild.length
                  ? `${filesBeforeBuild.length} file(s)`
                  : "no existing files",
                status: "done",
                group: "read",
                phase: "understand",
              });
              const operations: FileOperation[] = filesBeforeBuild.map((file) => ({
                type: "read",
                path: file.path,
                bytes: file.content.length,
                status: "done",
              }));
              // Generation failures are REAL failures. They surface as a failed
              // step carrying the real model/gateway error and abort the tool —
              // never a degraded single-file result presented as success.
              let analysis: Awaited<ReturnType<typeof analyseBrief>>;
              let built: Awaited<ReturnType<typeof buildPremiumSite>>;
              try {
                analysis = await analyseBrief({
                  prompt: [
                    prompt,
                    design_direction ? `Design direction: ${design_direction}` : "",
                    pages?.length ? `Pages: ${pages.join(", ")}` : "",
                    sections?.length ? `Sections: ${sections.join(", ")}` : "",
                  ]
                    .filter(Boolean)
                    .join("\n"),
                  projectName: project.name,
                  existingFiles: filesBeforeBuild.map((f) => f.path),
                  modelId,
                });
                emitStep({
                  id: `${runId}-gen`,
                  label: "Writing the site",
                  detail: `${analysis.pages.join(", ")} · ${analysis.files.join(", ")}`,
                  status: "running",
                  phase: "build",
                });
                const powerMode = body.powerMode === true;
                built = await buildPremiumSite({
                  prompt,
                  analysis,
                  planSteps: steps ?? undefined,
                  previousFiles: filesBeforeBuild,
                  name: name ?? project.name,
                  modelId,
                  powerMode,
                  onStage: (stage, status, detail) => {
                    if (stage === "draft" && !powerMode) return;
                    emitStep({
                      id: `${runId}-${stage}`,
                      label:
                        stage === "draft" ? "Drafting with the base model" : "Refining with Codestral",
                      detail,
                      status,
                      phase: "build",
                    });
                  },
                });
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                emitStep({
                  id: `${runId}-gen`,
                  label: "Writing the site",
                  status: "error",
                  error: message,
                  phase: "build",
                });
                throw new Error(`Build failed — no files were written. ${message}`);
              }



              emitStep({
                id: `${runId}-gen`,
                label: "Writing the site",
                detail: `${built.files.length} file(s) generated`,
                status: "done",
                phase: "build",
              });

              const normalisedFiles = built.files.map((file) => ({
                path: normaliseProjectPath(file.path),
                content: file.content,
              }));
              const fileSetId = crypto.randomUUID();

              // A successful tool result is emitted only after every file has been
              // written to durable storage. If an insert fails, the tool throws and
              // the AI SDK emits output-error instead of a fake checkmark.
              const fileRows = normalisedFiles.map((file) => ({
                  project_id: projectId,
                  user_id: userId,
                  // File records are intentionally not assistant messages. This keeps
                  // durable code out of the chat transcript while retaining the
                  // existing RLS/ownership boundary.
                  role: "file",
                  content: null,
                  parts: {
                    project_file: {
                      file_set_id: fileSetId,
                      path: file.path,
                      content: file.content,
                    },
                  },
                }));
              emitStep({
                id: `${runId}-write`,
                label: "Writing files",
                detail: `${normalisedFiles.length} file(s)`,
                status: "running",
                group: "write",
                phase: "build",
              });
              const { error: fileWriteError } = await supabase.from("messages").insert(fileRows);
              if (fileWriteError) {
                emitStep({
                  id: `${runId}-write`,
                  label: "Writing files",
                  status: "error",
                  error: fileWriteError.message,
                  group: "write",
                  phase: "build",
                });
                throw new Error(`Writing project files failed: ${fileWriteError.message}`);
              }
              for (const file of normalisedFiles) {
                emitStep({
                  id: `${runId}-w-${file.path}`,
                  label: `Writing ${file.path}`,
                  detail: `${(file.content.length / 1024).toFixed(1)} KB`,
                  status: "done",
                  group: "write",
                  path: file.path,
                  parent: `${runId}-write`,
                  phase: "build",
                });
                operations.push({
                  type: "write",
                  path: file.path,
                  bytes: file.content.length,
                  status: "done",
                });
              }

              emitStep({
                id: `${runId}-write`,
                label: "Writing files",
                detail: `${normalisedFiles.length} file(s) written to project storage`,
                status: "done",
                group: "write",
                phase: "build",
              });

              // Real asset + link verification against the files we just wrote.
              emitStep({
                id: `${runId}-verify`,
                label: "Verifying assets and links",
                status: "running",
                phase: "verify",
              });
              const verification = await verifyAssetsAndLinks(normalisedFiles);
              emitStep({
                id: `${runId}-verify`,
                label: "Verifying assets and links",
                detail: verification.broken.length
                  ? `${verification.checked} checked · ${verification.broken.length} problem(s): ${verification.broken
                      .slice(0, 3)
                      .map((b) => `${b.url} (${b.reason})`)
                      .join(", ")}`
                  : `${verification.checked} checked · all reachable`,
                status: "done",
                phase: "verify",
              });

              emitStep({
                id: `${runId}-review`,
                label: "Reviewing the build",
                detail: built.issues.length
                  ? `fixed: ${built.issues.slice(0, 3).join("; ")}`
                  : "self-review passed",
                status: "done",
                phase: "verify",
              });

              emitStep({
                id: `${runId}-db`,
                label: "Modifying database",
                detail: "projects.preview_html, projects.status",
                status: "running",
                phase: "build",
              });
              const { error: projectUpdateError } = await supabase
                .from("projects")
                .update({
                  preview_html: built.html,
                  status: "built",
                  name: project.name === "New Project" && name ? name.slice(0, 120) : project.name,
                })
                .eq("id", projectId)
                .eq("user_id", userId);
              if (projectUpdateError) {
                emitStep({
                  id: `${runId}-db`,
                  label: "Modifying database",
                  status: "error",
                  error: projectUpdateError.message,
                  phase: "build",
                });
                throw new Error(`Saving preview failed: ${projectUpdateError.message}`);
              }
              emitStep({
                id: `${runId}-db`,
                label: "Modifying database",
                detail: "projects.preview_html, projects.status",
                status: "done",
                phase: "build",
              });

              // A12: a real, restorable checkpoint row — the preview HTML and the
              // real file list written in this step.
              const { data: checkpointRow } = await supabase
                .from("project_checkpoints")
                .insert({
                  project_id: projectId,
                  user_id: userId,
                  summary:
                    built.issues.length > 0
                      ? `${normalisedFiles.length} file(s) written · self-review fixed ${built.issues.length} issue(s)`
                      : `${normalisedFiles.length} file(s) written · self-review passed`,
                  files_changed: normalisedFiles.map((f) => ({
                    path: f.path,
                    bytes: f.content.length,
                  })) as never,
                  html_snapshot: built.html,
                })
                .select("id")
                .maybeSingle();

              emitStep({
                id: `${runId}-checkpoint`,
                label: "Saved checkpoint",
                detail: `${normalisedFiles.length} file(s) · ${Math.round(
                  (Date.now() - startedAt) / 1000,
                )}s${checkpointRow?.id ? " · restorable" : ""}`,
                status: "done",
                phase: "build",
              });

              const { diffFileSets } = await import("@/lib/project-map.server");
              const diffs = diffFileSets(filesBeforeBuild, normalisedFiles);
              const checks = await autoCheck(normalisedFiles, runId);

              return {
                diffs,
                checks,
                checkpoint: {
                  id: fileSetId,
                  at: new Date().toISOString(),
                  seconds: Math.round((Date.now() - startedAt) / 1000),
                  files: normalisedFiles.map((f) => ({
                    path: f.path,
                    bytes: f.content.length,
                  })),
                },
                verification,
                code: built.html,
                files: normalisedFiles.map((f) => ({ path: f.path, bytes: f.content.length })),
                allFiles: normalisedFiles,
                operations,
                review: built.issues,
                summary: `Wrote ${normalisedFiles.length} file${
                  normalisedFiles.length === 1 ? "" : "s"
                } to durable project storage: ${normalisedFiles.map((f) => f.path).join(", ")}.${
                  built.issues.length
                    ? ` Self-review fixed: ${built.issues.slice(0, 4).join("; ")}.`
                    : " Self-review passed."
                }`,
              };
            },
          }),
        };
        const tools: ToolSet =
          intent === "conversation"
            ? {}
            : planMode
              ? Object.fromEntries(
                  Object.entries(baseTools).filter(
                    ([name]) =>
                      name !== "build_website" &&
                      name !== "apply_patch" &&
                      name !== "rename_file" &&
                      name !== "restore_checkpoint",
                  ),
                )
              : canBuild
                ? baseTools
                : Object.fromEntries(
                    Object.entries(baseTools).filter(
                      ([name]) =>
                        name !== "build_website" &&
                        name !== "apply_patch" &&
                        name !== "rename_file" &&
                        name !== "restore_checkpoint" &&
                        name !== "propose_plan" &&
                        name !== "score_prompt" &&
                        name !== "enhance_prompt" &&
                        name !== "analyze_request",
                    ),
                  );


        const stream = createUIMessageStream({
          originalMessages: messages,
          execute: async ({ writer }) => {
            streamWriter = writer as unknown as { write: (part: unknown) => void };
            writer.write({
              type: "data-classify",
              data: { intent, confidence, path: intentLabel[intent] },
            });
            let provider;
            try {
              provider = getModelProvider(modelId);
            } catch (err) {
              throw new Error(describeAiError(err, modelId).message);
            }
            const result = streamText({
              model: provider,
              system,
              messages: mergeSameRole<ModelMessage>(
                withoutEmptyTurns<ModelMessage>(
                  await convertToModelMessages(
                    sanitizeHistory(messages, Object.keys(tools).length > 0).slice(-30),
                  ),
                ),
              ),
              tools,
              stopWhen: stepCountIs(60),
              providerOptions: getModelProviderOptions(modelId, body.reasoning),
              onError: ({ error }: { error: unknown }) => {
                console.error("[build-chat] streamText error", error);
              },
            });
            writer.merge(
              result.toUIMessageStream({
                onError: (error: unknown) => describeAiError(error, modelId).message,
              }),
            );
          },
          onError: (error: unknown) => describeAiError(error, modelId).message,
          onFinish: async ({ responseMessage }: { responseMessage?: UIMessage }) => {
            try {
              if (lastUser) {
                await supabase.from("messages").insert({
                  project_id: projectId,
                  user_id: userId,
                  role: "user",
                  content: textOf(lastUser),
                  parts: JSON.parse(JSON.stringify({ ui: lastUser.parts ?? [] })),
                });
              }
              if (responseMessage) {
                await supabase.from("messages").insert({
                  project_id: projectId,
                  user_id: userId,
                  role: "assistant",
                  content: textOf(responseMessage),
                  parts: JSON.parse(
                    JSON.stringify({
                      ui: responseMessage.parts ?? [],
                      intent_classification: intent,
                    }),
                  ),
                });
              }
            } catch (e) {
              console.error("build-chat persist error", e);
            } finally {
              byokRelease?.();
            }
          },
        });

        return createUIMessageStreamResponse({ stream });
      },
    },
  },
});
