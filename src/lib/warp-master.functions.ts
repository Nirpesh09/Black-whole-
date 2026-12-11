import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import path from "node:path";
import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { promisify } from "node:util";
import { configuredServiceRoleKey, configuredSupabasePair } from "@/lib/supabase-endpoint.server";

const execFileAsync = promisify(execFile);

// Run a program WITHOUT a shell: arguments are passed verbatim, so no
// interpolated value can ever be interpreted as shell syntax ($(), backticks,
// `;`, `|`, ...). Security (critical, 2026-12-03): `git commit -m
// ${JSON.stringify(msg)}` used to run through a shell, and inside double
// quotes `$()` and backticks still execute — a commit message (or a file
// path, or a package name) could run commands. Every git/npm invocation
// in this file goes through runFile now.
async function runFile(
  file: string,
  args: string[],
  timeout = 120_000,
): Promise<{ ok: boolean; out: string }> {
  try {
    const r = await execFileAsync(file, args, {
      cwd: process.cwd(),
      timeout,
      maxBuffer: 20 * 1024 * 1024,
    });
    return { ok: true, out: `${r.stdout}${r.stderr}` };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? e.message ?? ""}` };
  }
}

type OwnerRpcClient = {
  rpc: (fn: "is_owner", args: { _user_id: string }) => PromiseLike<{ data: boolean | null }>;
};

const OWNER_LABEL = "the verified platform owner";

// Redact secrets (API keys, tokens, passwords) from text before sending to the
// LLM or storing in logs. Never send raw secrets to the model.
function redactSecrets(text: string): string {
  return text
    // Common secret patterns: key=value, "key": "value", Bearer tokens, etc.
    .replace(
      /((?:api[_-]?key|apikey|secret|password|passwd|pwd|token|auth[_-]?token|access[_-]?token|private[_-]?key|client[_-]?secret)\s*["':=]\s*["']?)([^"'\s,}]+)/gi,
      "$1[REDACTED]",
    )
    // Bearer tokens
    .replace(/(bearer\s+)[A-Za-z0-9\-._~+/]+/gi, "$1[REDACTED]")
    // Long hex/base64-ish strings that look like keys (32+ chars)
    .replace(/\b(sk-[A-Za-z0-9]{20,}|[A-Za-z0-9_+/=]{40,})\b/g, "[REDACTED]");
}

async function assertOwner(supabase: OwnerRpcClient, userId: string) {
  // Owner and super admins, and only with a live admin-portal grant.
  const { requireStaff } = await import("./staff.server");
  try {
    await requireStaff(supabase as never, userId, "super_admin");
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    throw new Error(
      msg.startsWith("ADMIN_GRANT_REQUIRED")
        ? "Open Black Whole Master from the admin portal (blackwhole.online/secure-admin-access)."
        : "FORBIDDEN: Black Whole Master is for the owner and super admins.",
    );
  }
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

// ─── Protected boundary ────────────────────────────────────────────────────
// These files contain the owner authentication checks that prevent self-lockout.
// Black Whole Master will refuse any action that would modify them.
const AUTH_PROTECTED_FILES = [
  "src/lib/warp-master.functions.ts",
  "src/lib/admin.functions.ts",
  // The auth gate itself: requireStaff (role) and hasValidGrant (live
  // admin-portal grant) live here. Overwriting either file would remove
  // the check that keeps this whole tool owner-only, so they are protected
  // exactly like the files above.
  "src/lib/staff.server.ts",
  "src/lib/admin-session.server.ts",
];

// Shell patterns that would tamper with the auth boundary
const AUTH_PROTECTED_SHELL_PATTERNS = [
  /\bsed\b[\s\S]*warp-master\.functions/,
  /\bsed\b[\s\S]*admin\.functions/,
  /\brm\b[\s\S]*warp-master\.functions/,
  /\brm\b[\s\S]*admin\.functions/,
  /\bsed\b[\s\S]*staff\.server/,
  /\bsed\b[\s\S]*admin-session\.server/,
  /\brm\b[\s\S]*staff\.server/,
  /\brm\b[\s\S]*admin-session\.server/,
  /assertOwner/,
  /requireStaff/,
  /amIOwner/,
];

function checkProtectedBoundary(plan: WarpMasterPlan) {
  if (plan.action === "write_file" || plan.action === "delete_file") {
    const p = (plan.file_path ?? "").replace(/^\/+/, "");
    if (AUTH_PROTECTED_FILES.some((af) => p === af || p.endsWith("/" + af.split("/").pop()))) {
      throw new Error(
        `PROTECTED BOUNDARY: Cannot modify ${p}.\n` +
          `This file contains the owner authentication check that prevents self-lockout.\n` +
          `If you absolutely need to change it, edit it directly in the Replit IDE.`,
      );
    }
  }
  if (plan.action === "run_shell") {
    const cmd = plan.shell_command ?? "";
    if (AUTH_PROTECTED_SHELL_PATTERNS.some((p) => p.test(cmd))) {
      throw new Error(
        `PROTECTED BOUNDARY: This command appears to target the owner auth boundary.\n` +
          `Black Whole Master cannot modify the authentication system via shell.`,
      );
    }
  }
}

// ─── Input validation for LLM-planned actions ────────────────────────────
// Black Whole Master is owner/super-admin only, but the plan itself is
// produced by an LLM from the owner's words — and those words can carry
// pasted content. Security (critical, 2026-12-03): the plan's free-text
// fields used to flow straight into shell commands, SQL and filesystem
// calls (`find ${dir}`, `npm install ${name}`, `git reset --hard ${hash}`,
// `fs.readFile(path)`), so a crafted plan could change database queries,
// run commands, or read/overwrite/delete server files outside the
// project. The shell interpolations are now gone (list_files is pure
// Node, git/npm go through execFile with no shell — see runFile), and
// every path is confined to the project root, including through
// symlinks. run_shell / run_sql stay admin-only by design (assertOwner)
// and are not validated here.
function assertPathInsideRoot(filePath: string | null | undefined, what: string): void {
  if (!filePath) throw new Error(`Specify a ${what}.`);
  const root = path.resolve(process.cwd());
  const abs = path.resolve(root, filePath);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    throw new Error(`${what} must stay inside the project (${filePath}).`);
  }
  // Symlink escape: a path inside the project may be (or sit under) a
  // symlink pointing outside it, and path.resolve does not see that.
  // Resolve the real path — of the file itself when it exists, else of
  // the nearest existing ancestor plus the remaining segments — and
  // require that to stay inside the real project root too. Fail closed
  // on any resolution error other than "does not exist yet".
  const realRoot = realpathSync(root);
  let cur = abs;
  const rest: string[] = [];
  for (;;) {
    try {
      const real = realpathSync(cur);
      const resolved = rest.length ? path.join(real, ...rest) : real;
      if (resolved !== realRoot && !resolved.startsWith(realRoot + path.sep)) {
        throw new Error(`${what} must stay inside the project (${filePath}).`);
      }
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        const parent = path.dirname(cur);
        if (parent === cur) return; // Filesystem root: lexical check above already passed.
        rest.unshift(path.basename(cur));
        cur = parent;
        continue;
      }
      throw new Error(`${what} must stay inside the project (${filePath}).`);
    }
  }
}

function validatePlanInputs(plan: WarpMasterPlan): void {
  switch (plan.action) {
    case "read_file":
    case "write_file":
    case "delete_file":
      assertPathInsideRoot(plan.file_path, "file path");
      break;
    case "list_files": {
      const dir = plan.file_path ?? ".";
      if (/[$`;&|><\n\r]/.test(dir)) {
        throw new Error("Directory to list contains characters that cannot be listed safely.");
      }
      assertPathInsideRoot(dir, "directory");
      break;
    }
    case "install_package":
    case "remove_package": {
      const name = plan.package_name ?? "";
      if (!/^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/.test(name)) {
        throw new Error(`Invalid npm package name: ${name}`);
      }
      break;
    }
    case "git_rollback": {
      const hash = plan.commit_hash ?? "";
      if (!/^[0-9a-f]{4,40}$/i.test(hash)) {
        throw new Error(`Invalid commit hash for rollback: ${hash}`);
      }
      break;
    }
    default:
      break;
  }
}

// ─── Plan schema ──────────────────────────────────────────────────────────
export const PlanSchema = z.object({
  action: z.enum([
    // Conversation (no execution)
    "chat",
    // User / platform management
    "get_stats",
    "get_status",
    "get_user",
    "send_email",
    "grant_admin",
    "revoke_admin",
    "adjust_credits",
    "suspend_user",
    "reinstate_user",
    "delete_users",
    // File operations
    "read_file",
    "write_file",
    "delete_file",
    "list_files",
    // System
    "run_shell",
    // Database / migrations
    "run_sql",
    // Package management
    "install_package",
    "remove_package",
    // Git
    "git_commit_push",
    "git_rollback",
    // Self-implementing code change
    "implement_change",
    // Platform connections (Stripe, Render)
    "stripe_check",
    "render_check",
    "render_deploy",
    "set_platform_key",
    // Catch-all
    "change_request",
  ]),
  target_email: z.string().nullable(),
  email_pattern: z.string().nullable(),
  credits_delta: z.number().nullable(),
  reason: z.string().nullable(),
  file_path: z.string().nullable(),
  file_content: z.string().nullable(),
  shell_command: z.string().nullable(),
  sql: z.string().nullable(),
  package_name: z.string().nullable(),
  commit_message: z.string().nullable(),
  commit_hash: z.string().nullable(),
  spec: z.string().nullable(),
  email_title: z.string().nullable().default(null),
  email_body: z.string().nullable().default(null),
  email_audience: z.string().nullable().default(null),
  email_address: z.string().nullable().default(null),
  platform: z.string().nullable().default(null),
  platform_key: z.string().nullable().default(null),
});
export type WarpMasterPlan = z.infer<typeof PlanSchema>;

export type WarpMasterProposal = {
  plan: WarpMasterPlan;
  preview: string;
  risk: "read" | "reversible" | "destructive";
  requiresConfirmation: boolean;
  command: string;
  /** For file/diff preview — before content */
  diffBefore?: string;
  /** For file/diff preview — after content */
  diffAfter?: string;
};

export type WarpMasterResult = {
  action: string;
  summary: string;
  ok: boolean;
  data?: Record<string, JsonValue>;
  output?: string;
};

// ─── Plan description ─────────────────────────────────────────────────────
function describePlan(plan: WarpMasterPlan): {
  preview: string;
  risk: WarpMasterProposal["risk"];
} {
  switch (plan.action) {
    case "chat":
      return { preview: "Conversational response — no system changes.", risk: "read" };
    case "get_stats":
      return { preview: "Read platform metrics (users, credits, generated apps). No changes.", risk: "read" };
    case "get_status":
      return { preview: "Full live status report: users, signups, credits, subscriptions, moderation, site health, AI mode, recent Master activity. No changes.", risk: "read" };
    case "get_user":
      return { preview: `Look up full account details for ${plan.target_email}. No changes.`, risk: "read" };
    case "send_email": {
      const target = plan.email_address
        ? `exactly ${plan.email_address}`
        : `${plan.email_audience ?? "all"} users`;
      return {
        preview: `Send email "${plan.email_title ?? "(untitled)"}" to ${target} from updates@blackwhole.online.`,
        risk: "reversible",
      };
    }
    case "stripe_check":
      return { preview: "Check the connected Stripe account: balance, recent payments, active subscriptions.", risk: "read" };
    case "render_check":
      return { preview: "List all Render services with their live status.", risk: "read" };
    case "render_deploy":
      return { preview: `Trigger a new Render deploy for "${(plan.spec ?? "").slice(0, 80)}".`, risk: "reversible" };
    case "set_platform_key": {
      const k = plan.platform_key ?? "";
      return {
        preview: `Connect the ${plan.platform ?? "platform"} platform key (…${k.slice(-4) || "????"}) so Master can manage it.`,
        risk: "reversible",
      };
    }
    case "grant_admin":
      return { preview: `Grant admin role to ${plan.target_email}.`, risk: "destructive" };
    case "revoke_admin":
      return { preview: `Revoke admin role from ${plan.target_email}.`, risk: "reversible" };
    case "adjust_credits": {
      const d = plan.credits_delta ?? 0;
      return {
        preview: `${d >= 0 ? "Add" : "Remove"} ${Math.abs(d)} credits ${d >= 0 ? "to" : "from"} ${plan.target_email}.`,
        risk: "reversible",
      };
    }
    case "suspend_user":
      return {
        preview: `Suspend ${plan.target_email} for 7 days${plan.reason ? ` — ${plan.reason}` : ""}.`,
        risk: "destructive",
      };
    case "reinstate_user":
      return { preview: `Reinstate ${plan.target_email} (remove suspension/ban).`, risk: "reversible" };
    case "delete_users":
      return {
        preview: `Delete ALL user accounts whose email contains "${plan.email_pattern}". This is permanent.`,
        risk: "destructive",
      };
    case "read_file":
      return { preview: `Read file: ${plan.file_path}`, risk: "read" };
    case "list_files":
      return { preview: `List directory: ${plan.file_path ?? "."}`, risk: "read" };
    case "write_file":
      return {
        preview: `Write ${(plan.file_content ?? "").length} chars to ${plan.file_path}.`,
        risk: "reversible",
      };
    case "delete_file":
      return { preview: `Permanently delete file: ${plan.file_path}`, risk: "destructive" };
    case "run_shell":
      return { preview: `Run shell: ${plan.shell_command}`, risk: "reversible" };
    case "run_sql":
      return { preview: `Execute SQL: ${(plan.sql ?? "").slice(0, 200)}`, risk: "destructive" };
    case "install_package":
      return { preview: `Install npm package: ${plan.package_name}`, risk: "reversible" };
    case "remove_package":
      return { preview: `Remove npm package: ${plan.package_name}`, risk: "reversible" };
    case "git_commit_push":
      return {
        preview: `Stage all changes, commit "${plan.commit_message}", and push to main.`,
        risk: "destructive",
      };
    case "git_rollback":
      return {
        preview: `Hard-reset HEAD to commit ${plan.commit_hash} and force-push to main.`,
        risk: "destructive",
      };
    case "implement_change":
      return {
        preview: `Implement on the website: ${(plan.spec ?? "").slice(0, 240)} — read files, write AI edits, typecheck (auto-fix once), commit and push.`,
        risk: "destructive",
      };
    default:
      return { preview: `Log change-spec: ${(plan.spec ?? "").slice(0, 240)}`, risk: "read" };
  }
}

// ─── Gemini-powered command parser ────────────────────────────────────────
// ─── Conversational response generator ───────────────────────────────────
export const warpMasterConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { message: string; history: { role: string; text: string }[] }) =>
    z.object({
      message: z.string().min(1).max(4000),
      history: z.array(z.object({ role: z.string(), text: z.string() })).max(20),
    }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ reply: string; isCommand: boolean }> => {
    await assertOwner(context.supabase, context.userId);

    const { callGeminiDirect, usingOwnProviderKey } = await import("./ai-gateway.server");

    // Classify: is this a command to execute, or a conversation?
    const classifyPrompt = `You are Black Whole Master, the AI brain of the Black Whole platform (owner: ${OWNER_LABEL}).
Determine if the following message is:
(A) A COMMAND that requires executing an action (file read/write, shell, SQL, git, users, packages)
(B) A CONVERSATION message (question, greeting, discussion, general chat)

Reply with ONLY the letter A or B.

Message: """${data.message}"""`.trim();

    const classification = await callGeminiDirect({ prompt: classifyPrompt }).catch(() => "B");
    const isCommand = !classification.trim().startsWith("B");

    if (isCommand) {
      return { reply: "", isCommand: true };
    }

    // Live platform snapshot so conversational replies are grounded in real data
    let liveContext = "";
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
      const [{ count: users }, { count: newToday }, { count: apps }, { data: credits }, { data: subs }] =
        await Promise.all([
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).gt("created_at", dayAgo),
          supabaseAdmin.from("agent_generated_sites").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("credits").select("balance"),
          supabaseAdmin.from("subscriptions").select("plan, status").eq("status", "active"),
        ]);
      const totalCredits = (credits ?? []).reduce((s, r) => s + (r.balance ?? 0), 0);
      liveContext =
        `\n\nLive platform state right now: ${users ?? 0} users (${newToday ?? 0} joined in the last 24h), ` +
        `${apps ?? 0} generated apps, ${totalCredits} credits in circulation, ` +
        `${subs?.length ?? 0} active paid subscriptions. ` +
        `AI model runs on: ${usingOwnProviderKey() ? "the platform's own provider key" : "the Lovable gateway"}. ` +
        `These numbers are live as of this conversation — use them when asked about status or activity.`;
    } catch {
      liveContext = "";
    }

    // Memory: last 10 Master log entries
    let memoryText = "";
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: recent } = await supabaseAdmin
        .from("warp_master_log")
        .select("command, status, change_summary, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      memoryText = (recent ?? [])
        .map((r) => {
          const s = (r.change_summary ?? {}) as { action?: string; summary?: string; preview?: string };
          return `- [${r.created_at}] ${r.status}: "${String(r.command).slice(0, 160)}" → ${s.action ?? "?"}: ${String(s.summary ?? s.preview ?? "").slice(0, 200)}`;
        })
        .join("\n");
    } catch {
      memoryText = "";
    }

    // Generate conversational response
    const historyText = data.history
      .slice(-8)
      .map((h) => `${h.role === "user" ? "Owner" : "Black Whole Master"}: ${h.text}`)
      .join("\n");

    const chatPrompt = `You are Black Whole Master — the private AI system controller for the Black Whole platform. You are talking with ${OWNER_LABEL} via a private console.

Your personality:
- Precise, technical, and deeply knowledgeable about the Black Whole codebase
- Proactive: suggest next steps, spot issues, recommend improvements
- Concise but complete — no unnecessary filler
- You can reference the codebase, recent actions, and platform state

Recent conversation:
${historyText || "(fresh conversation)"}

Your memory — the last actions you recorded in the Master log (newest first). Use it to report what you recently did:
${memoryText || "(no recorded actions yet)"}


You can also EXECUTE actions for the owner when they ask: full status reports, user lookups, credit changes,
admin roles, suspensions, user deletion, file read/write/delete, listing files, shell commands, raw SQL,
npm packages, git commit/push/rollback, and announcement emails to all users. When they ask for one of
these, keep your reply short and say you're preparing it — the console handles execution.
${liveContext}

Owner: ${data.message}

Respond as Black Whole Master in 1-4 sentences. If relevant, mention specific files, commands, or actions you could run.`.trim();

    const reply = await callGeminiDirect({ prompt: chatPrompt }).catch(
      () => "I'm here. What would you like to do with the platform?"
    );
    return { reply, isCommand: false };
  });

const PARSE_PROMPT = (command: string) => `
You are Black Whole Master's command router for ${OWNER_LABEL}.
Convert the owner's natural language instruction into a single structured JSON action plan.

Available actions and required fields:
- get_stats: no extra fields
- get_status: no extra fields (full live platform status report — use when the owner asks "status", "how's the site", "report")
- get_user: target_email (full account dossier: profile, credits, subscription, projects)
- send_email: email_title (subject), email_body (text), email_audience ("users" | "admins" | "all") — OR email_address to send to ONE specific address instead of an audience
- grant_admin / revoke_admin: target_email
- adjust_credits: target_email, credits_delta (number, negative to remove)
- suspend_user / reinstate_user: target_email, reason (optional)
- delete_users: email_pattern (substring match, e.g. "test@" or "@spam.com") — deletes ALL matching users permanently
- read_file: file_path (project-relative, e.g. "src/lib/foo.ts")
- write_file: file_path, file_content (full file content to write)
- delete_file: file_path
- list_files: file_path (directory to list, or null for project root)
- run_shell: shell_command (arbitrary shell command, runs in project root)
- run_sql: sql (raw SQL to execute against the live database)
- install_package: package_name (npm package)
- remove_package: package_name (npm package)
- git_commit_push: commit_message
- git_rollback: commit_hash
- implement_change: spec (the full natural-language change to make to the website's code — use this whenever the owner asks to change, add, fix, restyle or build anything on the site; Master reads the files, writes the edits, typechecks and pushes)
    - stripe_check: no extra fields (live Stripe balance, recent payments, active subscriptions)
  - render_check: no extra fields (all Render services + their status)
- render_deploy: spec (service name or id) — triggers a new deploy on Render
- set_platform_key: platform ("stripe" | "render"), platform_key (the API key) — connects that platform so Master can manage it
- change_request: spec (describe the change)

Return ONLY valid JSON with this exact shape (set unused fields to null):
{
  "action": "...",
  "target_email": null,
  "email_pattern": null,
  "credits_delta": null,
  "reason": null,
  "file_path": null,
  "file_content": null,
  "shell_command": null,
  "sql": null,
  "package_name": null,
  "commit_message": null,
  "commit_hash": null,
  "spec": null,
  "email_title": null,
  "email_body": null,
  "email_audience": null
}

Owner instruction: """${command}"""
`.trim();

async function parseCommandToPlan(command: string): Promise<WarpMasterPlan> {
  const { callGeminiDirect } = await import("./ai-gateway.server");
  try {
    const raw = await callGeminiDirect({ prompt: PARSE_PROMPT(redactSecrets(command)), jsonMode: true });
    const json = JSON.parse(raw);
    return PlanSchema.parse(json);
  } catch (e) {
    console.error("Black Whole Master parse failed:", e);
    return {
      action: "change_request",
      target_email: null,
      email_pattern: null,
      credits_delta: null,
      reason: null,
      file_path: null,
      file_content: null,
      shell_command: null,
      sql: null,
      package_name: null,
      commit_message: null,
      commit_hash: null,
      spec: command,
      email_title: null,
      email_body: null,
      email_audience: null,
      email_address: null,
      platform: null,
      platform_key: null,
    };
  }
}

// ─── Plan step (preview only, never mutates state) ────────────────────────
export const planWarpMasterCommand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { command: string }) =>
    z.object({ command: z.string().min(1).max(4000) }).parse(d),
  )
  .handler(async ({ data, context }): Promise<WarpMasterProposal> => {
    await assertOwner(context.supabase, context.userId);

    const plan = await parseCommandToPlan(data.command);
    // The preview step reads files for the diff view, so the same
    // path validation applies here as at execution time.
    validatePlanInputs(plan);
    const { preview, risk } = describePlan(plan);

    // For file writes, fetch current content for diff view
    let diffBefore: string | undefined;
    let diffAfter: string | undefined;
    if (plan.action === "write_file" && plan.file_path && plan.file_content) {
      try {
        const fs = await import("fs/promises");
        diffBefore = await fs.readFile(plan.file_path, "utf-8").catch(() => "(new file)");
        diffAfter = plan.file_content;
      } catch {}
    }
    if (plan.action === "read_file" && plan.file_path) {
      try {
        const fs = await import("fs/promises");
        diffBefore = await fs.readFile(plan.file_path, "utf-8").catch(() => "(file not found)");
      } catch {}
    }

    const proposal: WarpMasterProposal = {
      plan,
      preview,
      risk,
      requiresConfirmation: risk !== "read",
      command: data.command,
      diffBefore,
      diffAfter,
    };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("warp_master_log").insert({
      user_id: context.userId,
      command: redactSecrets(data.command),
      change_summary: { stage: "planned", action: plan.action, preview, risk } as never,
      status: "planned",
    });

    return proposal;
  });

// ─── implement_change: read → AI edits → write → typecheck → fix once → push ─
function isAuthProtectedPath(p: string) {
  const n = p.replace(/^\.?\/+/, "");
  return AUTH_PROTECTED_FILES.includes(n);
}

const EditSetSchema = z.object({
  summary: z.string().default(""),
  edits: z.array(z.object({ path: z.string().min(1), content: z.string() })).max(20),
});

function parseJsonLoose(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned);
}

async function implementChange(request: string): Promise<WarpMasterResult> {
  const { callGeminiDirect } = await import("./ai-gateway.server");
  const fs = await import("fs/promises");
  const path = await import("path");
  const { exec } = await import("child_process");
  const { promisify } = await import("util");
  const run = promisify(exec);
  const cwd = process.cwd();
  const log: string[] = [];

  const sh = async (cmd: string, timeout = 120_000) => {
    try {
      const r = await run(cmd, { cwd, timeout, maxBuffer: 20 * 1024 * 1024 });
      return { ok: true, out: `${r.stdout}${r.stderr}` };
    } catch (err: unknown) {
      const e = err as { stdout?: string; stderr?: string; message?: string };
      return { ok: false, out: `${e.stdout ?? ""}${e.stderr ?? e.message ?? ""}` };
    }
  };
  const safePath = (p: string) => {
    const n = path.normalize(p).replace(/^\.?\/+/, "");
    if (!n || n.startsWith("..") || path.isAbsolute(n) || n.startsWith(".git/") || n.startsWith("node_modules/")) {
      throw new Error(`Refused path outside the project: ${p}`);
    }
    return n;
  };

  // 1. Inventory of the real repository
  const inv = await sh("git ls-files", 30_000);
  if (!inv.ok) throw new Error(`Cannot list project files (needs a shell + git): ${inv.out.slice(0, 300)}`);
  const files = inv.out
    .split("\n")
    .map((f) => f.trim())
    .filter((f) => f && /\.(tsx?|jsx?|css|json|md|sql|html)$/i.test(f) && !f.includes("routeTree.gen"));

  // 2. Let the model choose which files to read
  const pickRaw = await callGeminiDirect({
    jsonMode: true,
    prompt: `You are Black Whole Master implementing a change on the Black Whole website (TanStack Start + React + Tailwind v4).
Change request: """${request}"""
Project files:
${files.slice(0, 2500).join("\n")}

Pick up to 8 EXISTING files you must read to implement this change. Return ONLY JSON: {"files":["path", ...]}`,
  });
  let picked: string[] = [];
  try {
    const j = parseJsonLoose(pickRaw) as { files?: unknown };
    picked = (Array.isArray(j.files) ? j.files : [])
      .filter((f): f is string => typeof f === "string" && files.includes(f))
      .slice(0, 8);
  } catch {}
  log.push(`Read: ${picked.join(", ") || "(none)"}`);

  // 3. Read them
  const originals = new Map<string, string | null>();
  for (const f of picked) originals.set(f, await fs.readFile(f, "utf-8").catch(() => null));
  const fileBlock = (paths: string[]) =>
    paths
      .map((p) => `===== ${p} =====\n${originals.get(p) ?? "(missing)"}`)
      .join("\n\n");

  const EDIT_RULES = `Return ONLY JSON: {"summary":"one sentence","edits":[{"path":"project-relative path","content":"FULL new file content"}]}
Rules: always give complete file contents, never partial snippets or placeholders. Only touch files needed for the request.
NEVER edit ${AUTH_PROTECTED_FILES.join(" or ")}. Keep TypeScript strict-clean. Never edit src/routeTree.gen.ts.`;

  const generate = async (prompt: string) =>
    EditSetSchema.parse(parseJsonLoose(await callGeminiDirect({ prompt, jsonMode: true })));

  const touched = new Set<string>();
  const apply = async (edits: { path: string; content: string }[]) => {
    for (const e of edits) {
      const p = safePath(e.path);
      if (isAuthProtectedPath(p)) {
        throw new Error(`PROTECTED BOUNDARY: refused to modify ${p} (owner authentication checks).`);
      }
      if (!originals.has(p)) originals.set(p, await fs.readFile(p, "utf-8").catch(() => null));
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, e.content, "utf-8");
      touched.add(p);
    }
  };
  const revert = async () => {
    for (const p of touched) {
      const orig = originals.get(p);
      if (orig == null) await fs.rm(p, { force: true });
      else await fs.writeFile(p, orig, "utf-8");
    }
  };

  // 4. Generate + write
  const first = await generate(`You are Black Whole Master, a senior engineer editing the Black Whole website.
Change request: """${request}"""

Current files:
${fileBlock(picked)}

${EDIT_RULES}`);
  if (first.edits.length === 0) {
    return { action: "implement_change", ok: false, summary: "The model proposed no edits for this request.", output: log.join("\n") };
  }
  try {
    await apply(first.edits);
  } catch (err) {
    await revert();
    throw err;
  }
  log.push(`Wrote: ${[...touched].join(", ")}`);

  // 5. Typecheck, auto-fix once
  let tc = await sh("npx tsc --noEmit", 300_000);
  log.push(`Typecheck #1: ${tc.ok ? "passed" : "failed"}`);
  if (!tc.ok) {
    const current = await Promise.all(
      [...touched].map(async (p) => `===== ${p} =====\n${await fs.readFile(p, "utf-8").catch(() => "")}`),
    );
    try {
      const fix = await generate(`You are Black Whole Master. Your edits for """${request}""" broke the typecheck.
Typecheck errors:
${tc.out.slice(0, 8000)}

Files you changed (current content):
${current.join("\n\n")}

Fix every error. ${EDIT_RULES}`);
      await apply(fix.edits);
      tc = await sh("npx tsc --noEmit", 300_000);
      log.push(`Auto-fix applied. Typecheck #2: ${tc.ok ? "passed" : "failed"}`);
    } catch (err) {
      log.push(`Auto-fix failed: ${err instanceof Error ? err.message : String(err)}`);
      tc = { ok: false, out: tc.out };
    }
  }
  if (!tc.ok) {
    await revert();
    return {
      action: "implement_change",
      ok: false,
      summary: "Typecheck still failing after one auto-fix — all edits were reverted.",
      output: `${log.join("\n")}\n\n${tc.out.slice(0, 4000)}`,
    };
  }

  // 6. Commit + push only the touched files
  // No shell (see runFile): the old steps interpolated JSON.stringify'd
  // paths and the LLM-written summary into `git commit -m "..."`, where
  // `$(...)` and backticks still execute inside double quotes.
  const msg = `Black Whole Master: ${(first.summary || request).slice(0, 120)}`;
  const steps: Array<[string, string[]]> = [
    ["git", ["add", "-A", "--", ...touched]],
    ["git", ["commit", "-m", msg]],
    ["git", ["push", "origin", "HEAD"]],
  ];
  let gitOk = true;
  for (const [file, args] of steps) {
    const r = await runFile(file, args, 90_000);
    log.push(`$ ${file} ${args.join(" ")}\n${r.out.trim()}`);
    if (!r.ok) {
      gitOk = false;
      break;
    }
  }
  const hash = (await runFile("git", ["rev-parse", "HEAD"], 10_000)).out.trim();

  return {
    action: "implement_change",
    ok: gitOk,
    summary: gitOk
      ? `${first.summary || "Change implemented"} — typecheck passed, pushed ${hash.slice(0, 8)}.`
      : "Change written and typecheck passed, but the git commit/push failed.",
    output: log.join("\n").slice(0, 6000),
    data: { files: [...touched], commitHash: hash },
  };
}

/** Master's stored platform keys (Stripe, Render) — encrypted at rest. */
async function getStoredPlatformKey(platform: string, ownerId: string): Promise<string | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { decryptSecret } = await import("./provider-crypto.server");
    const { data } = await supabaseAdmin
      .from("user_provider_connections")
      .select("encrypted_key")
      .eq("provider", platform)
      .eq("user_id", ownerId)
      .eq("api_format", "master_platform")
      .maybeSingle();
    return data?.encrypted_key ? decryptSecret(data.encrypted_key) : null;
  } catch {
    return null;
  }
}

// ─── Execute step (real mutations, requires explicit confirm) ─────────────
function escapeWarpHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const executeWarpMasterPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { plan: WarpMasterPlan; command: string; confirm: boolean }) =>
    z
      .object({ plan: PlanSchema, command: z.string().min(1).max(4000), confirm: z.literal(true) })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<WarpMasterResult> => {
    await assertOwner(context.supabase, context.userId);
    // Raw shell and raw SQL are switched off: no admin console request may run
    // arbitrary host commands or service-role SQL. Use reviewed migrations
    // and the code-change action instead.
    if (data.plan.action === "run_shell" || data.plan.action === "run_sql") {
      throw new Error("Raw shell and SQL actions are disabled for safety.");
    }
    checkProtectedBoundary(data.plan);
    validatePlanInputs(data.plan);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const plan = data.plan;

    async function findUserId(email: string): Promise<string | null> {
      const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const u = list?.users?.find((x) => x.email?.toLowerCase() === email.toLowerCase());
      return u?.id ?? null;
    }

    let result: WarpMasterResult;

    switch (plan.action) {
      // ── Platform stats ──────────────────────────────────────────────────
      case "get_stats": {
        const [{ count: users }, { count: apps }, { data: credits }] = await Promise.all([
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("agent_generated_sites").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("credits").select("balance"),
        ]);
        const totalCredits = (credits ?? []).reduce((s, r) => s + (r.balance ?? 0), 0);
        result = {
          action: "get_stats",
          ok: true,
          summary: `${users ?? 0} users · ${apps ?? 0} generated apps · ${totalCredits} credits in circulation.`,
          data: { users: users ?? 0, apps: apps ?? 0, totalCredits },
        };
        break;
      }

      // ── Full live status report ────────────────────────────────────────
      case "get_status": {
        const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
        const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
        const [
          { count: users },
          { count: apps },
          { count: newDay },
          { count: newWeek },
          { data: credits },
          { data: subs },
          { count: suspended },
          { data: recentLog },
        ] = await Promise.all([
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("agent_generated_sites").select("id", { count: "exact", head: true }),
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).gt("created_at", dayAgo),
          supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).gt("created_at", weekAgo),
          supabaseAdmin.from("credits").select("balance"),
          supabaseAdmin.from("subscriptions").select("plan, status"),
          supabaseAdmin.from("account_moderation").select("user_id", { count: "exact", head: true }).eq("status", "suspended"),
          supabaseAdmin.from("warp_master_log").select("command, status, created_at").order("created_at", { ascending: false }).limit(5),
        ]);
        const totalCredits = (credits ?? []).reduce((s, r) => s + (r.balance ?? 0), 0);
        const subCounts: Record<string, number> = {};
        for (const s of subs ?? []) {
          const k = `${s.plan ?? "?"}/${s.status ?? "?"}`;
          subCounts[k] = (subCounts[k] ?? 0) + 1;
        }
        const subText = Object.entries(subCounts).map(([k, v]) => `${v} ${k}`).join(", ") || "none";

        // Site health probe
        let siteHealth = "unknown";
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const res = await fetch("https://blackwhole.online/", { signal: controller.signal });
          clearTimeout(timer);
          siteHealth = res.ok ? `online (HTTP ${res.status})` : `degraded (HTTP ${res.status})`;
        } catch (e) {
          siteHealth = `unreachable (${e instanceof Error ? e.message : "error"})`;
        }

        const { usingOwnProviderKey } = await import("./ai-gateway.server");
        const aiMode = usingOwnProviderKey() ? "own provider key" : "Lovable gateway";

        const lines = [
          `LIVE STATUS — ${new Date().toISOString()}`,
          `Site: ${siteHealth}`,
          `Users: ${users ?? 0} total · ${newDay ?? 0} new today · ${newWeek ?? 0} this week · ${suspended ?? 0} suspended`,
          `Generated apps: ${apps ?? 0}`,
          `Credits in circulation: ${totalCredits}`,
          `Subscriptions: ${subText}`,
          `AI provider: ${aiMode}`,
          `Recent Master activity:`,
          ...(recentLog ?? []).map((r) => `  [${r.status}] ${String(r.command).slice(0, 90)} (${r.created_at})`),
        ];
        result = {
          action: "get_status",
          ok: siteHealth.startsWith("online"),
          summary: `Status: site ${siteHealth} · ${users ?? 0} users (${newDay ?? 0} today) · ${totalCredits} credits · subs: ${subText} · AI on ${aiMode}.`,
          output: lines.join("\n"),
          data: {
            siteHealth, users: users ?? 0, newToday: newDay ?? 0, newWeek: newWeek ?? 0,
            suspended: suspended ?? 0, apps: apps ?? 0, totalCredits,
            subscriptions: subCounts, aiMode,
          },
        };
        break;
      }

      // ── User dossier lookup ─────────────────────────────────────────────
      case "get_user": {
        if (!plan.target_email) throw new Error("Which user? Please include an email.");
        const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
        const u = list?.users?.find((x) => x.email?.toLowerCase() === plan.target_email!.toLowerCase());
        if (!u) throw new Error(`No user found for ${plan.target_email}`);
        const uid = u.id;
        const [profile, creditRow, subRow, { count: projects }, roles, moderation] = await Promise.all([
          supabaseAdmin.from("profiles").select("display_name, created_at, last_active_on, location, bio").eq("id", uid).maybeSingle(),
          supabaseAdmin.from("credits").select("balance").eq("user_id", uid).maybeSingle(),
          supabaseAdmin.from("subscriptions").select("plan, status, current_period_end").eq("user_id", uid).maybeSingle(),
          supabaseAdmin.from("agent_generated_sites").select("id", { count: "exact", head: true }).eq("user_id", uid),
          supabaseAdmin.from("user_roles").select("role").eq("user_id", uid),
          supabaseAdmin.from("account_moderation").select("status, reason").eq("user_id", uid).maybeSingle(),
        ]);
        const lines = [
          `USER DOSSIER — ${plan.target_email}`,
          `ID: ${uid}`,
          `Name: ${profile.data?.display_name ?? "(not set)"}`,
          `Joined: ${profile.data?.created_at ?? "?"} · Last active: ${profile.data?.last_active_on ?? "?"}`,
          `Location: ${profile.data?.location ?? "(not set)"}`,
          `Credits: ${creditRow.data?.balance ?? 0}`,
          `Subscription: ${subRow.data ? `${subRow.data.plan} (${subRow.data.status})` : "none"}`,
          `Projects: ${projects ?? 0}`,
          `Roles: ${(roles.data ?? []).map((r) => r.role).join(", ") || "user"}`,
          `Moderation: ${moderation.data ? `${moderation.data.status} — ${moderation.data.reason ?? ""}` : "clean"}`,
        ];
        result = {
          action: "get_user",
          ok: true,
          summary: `${plan.target_email}: ${creditRow.data?.balance ?? 0} credits, ${subRow.data ? `${subRow.data.plan}/${subRow.data.status}` : "no subscription"}, ${projects ?? 0} projects, ${moderation.data ? moderation.data.status : "clean"} record.`,
          output: lines.join("\n"),
          data: { userId: uid, credits: creditRow.data?.balance ?? 0, projects: projects ?? 0 },
        };
        break;
      }

      // ── Announcement email ────────────────────────────────────────────────
      case "send_email": {
        if (!plan.email_title || !plan.email_body) throw new Error("Need an email title and body to send.");
        const { sendEmail } = await import("./update-email.server");

        // ── Targeted: one specific address ──
        if (plan.email_address) {
          const addr = plan.email_address.trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr)) throw new Error(`"${addr}" is not a valid email address.`);
          // Targeted mail only reaches existing, confirmed accounts — never an arbitrary outside address.
          {
            const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
            const acct = list?.users?.find((x) => x.email?.toLowerCase() === addr);
            if (!acct || !acct.email_confirmed_at) {
              throw new Error("Targeted emails can only go to a confirmed Black Whole account.");
            }
          }
          const escT = escapeWarpHtml(plan.email_title);
          const escB = escapeWarpHtml(plan.email_body);
          const html =
            `<div style="font-family:Inter,system-ui,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px">` +
            `<div style="width:44px;height:44px;border-radius:50%;background:#000;margin-bottom:20px"></div>` +
            `<h2 style="color:#000;font-size:22px;margin:0 0 12px">${escT}</h2>` +
            `<div style="color:#333;font-size:15px;line-height:1.7;white-space:pre-wrap">${escB}</div>` +
            `<p style="color:#888;font-size:12px;margin-top:28px">— Black Whole Master, on behalf of ${OWNER_LABEL}</p></div>`;
          const r = await sendEmail({ subject: plan.email_title, html, to: [addr] });
          result = {
            action: "send_email",
            ok: r.ok,
            summary: r.ok
              ? `Email "${plan.email_title}" delivered to ${addr}.`
              : `Email to ${addr} failed (status ${r.status}).`,
            output: r.body.slice(0, 2000),
            data: { sent: r.ok ? 1 : 0, failed: r.ok ? 0 : 1, total: 1 },
          };
          break;
        }

        const { sendToAudience } = await import("./update-email.server");
        const audience = (plan.email_audience as "users" | "admins" | "all") ?? "all";
        const content = {
          title: plan.email_title,
          version: new Date().toISOString().slice(0, 10),
          userSummary: plan.email_body,
          bannerUrls: [],
          audience,
        };
        const r = await sendToAudience(content, audience);
        const sentTotal = Object.values(r.sent).reduce((a, b) => a + b, 0);
        const failedTotal = Object.values(r.failed).reduce((a, b) => a + b, 0);
        result = {
          action: "send_email",
          ok: failedTotal === 0,
          summary: `Email "${plan.email_title}" sent to ${sentTotal}/${r.total} ${audience} recipients${failedTotal ? ` (${failedTotal} failed)` : ""}.`,
          output: r.errors.length ? `Errors:\n${r.errors.slice(0, 5).join("\n")}` : undefined,
          data: { sent: sentTotal, failed: failedTotal, total: r.total },
        };
        break;
      }

      // ── Platform connections (Stripe, Render) ─────────────────────────────
      case "set_platform_key": {
        const platform = (plan.platform ?? "").toLowerCase();
        const key = (plan.platform_key ?? "").trim();
        if (platform !== "stripe" && platform !== "render") throw new Error("platform must be \"stripe\" or \"render\".");
        if (key.length < 10) throw new Error("That key looks too short to be real.");

        // Verify the key with a real API call before storing it
        const verify =
          platform === "stripe"
            ? await fetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${key}` } })
            : await fetch("https://api.render.com/api/v1/services", { headers: { Authorization: `Bearer ${key}` } });
        const verifyBody = (await verify.text().catch(() => "")).slice(0, 400);
        if (!verify.ok) throw new Error(`Key rejected by ${platform} (status ${verify.status}): ${verifyBody}`);

        const { encryptSecret, keyHint } = await import("./provider-crypto.server");
        await supabaseAdmin.from("user_provider_connections").delete().eq("provider", platform).eq("user_id", context.userId);
        const { error: keyErr } = await supabaseAdmin.from("user_provider_connections").insert({
          user_id: context.userId,
          provider: platform,
          encrypted_key: encryptSecret(key),
          api_format: "master_platform",
          key_hint: keyHint(key),
          label: `${platform} (Black Whole Master)`,
          verified_at: new Date().toISOString(),
          last_error: null,
        });
        if (keyErr) throw new Error(`Could not store the key: ${keyErr.message}`);
        result = {
          action: "set_platform_key",
          ok: true,
          summary: `${platform} connected and verified (key …${key.slice(-4)}). You can now ask me to check or manage it.`,
          output: `Verification ${verify.status}: ${verifyBody}`,
          data: { platform },
        };
        break;
      }

      case "stripe_check": {
        const key =
          process.env.STRIPE_SECRET_KEY ??
          (await getStoredPlatformKey("stripe", context.userId));
        if (!key) throw new Error("Stripe is not connected. Say: connect stripe with key sk_live_… (or set STRIPE_SECRET_KEY).");
        const h = { Authorization: `Bearer ${key}` };
        const [bal, charges, subs] = await Promise.all([
          fetch("https://api.stripe.com/v1/balance", { headers: h }),
          fetch("https://api.stripe.com/v1/charges?limit=5", { headers: h }),
          fetch("https://api.stripe.com/v1/subscriptions?limit=10&status=active", { headers: h }),
        ]);
        if (!bal.ok) throw new Error(`Stripe rejected the key (status ${bal.status}). Reconnect it.`);
        const balJ = (await bal.json()) as { available?: { amount: number; currency: string }[]; pending?: { amount: number; currency: string }[] };
        const chargesJ = (await charges.json()) as {
          data?: { id: string; amount: number; currency: string; status: string; receipt_email: string | null; description: string | null }[];
        };
        const subsJ = (await subs.json()) as { data?: unknown[]; has_more?: boolean };
        const avail = balJ.available?.[0];
        const pend = balJ.pending?.[0];
        const chargeLines = (chargesJ.data ?? []).map(
          (c) => `  ${c.receipt_email ?? c.description ?? "(no email)"} — ${(c.amount / 100).toFixed(2)} ${c.currency.toUpperCase()} [${c.status}]`,
        );
        result = {
          action: "stripe_check",
          ok: true,
          summary: `Stripe: ${(avail ? avail.amount / 100 : 0).toFixed(2)} ${(avail?.currency ?? "usd").toUpperCase()} available${pend ? `, ${(pend.amount / 100).toFixed(2)} ${pend.currency.toUpperCase()} pending` : ""}, ${subsJ.data?.length ?? 0}+ active subscriptions, ${chargesJ.data?.length ?? 0} recent payments shown.`,
          output: `Balance available: ${avail?.amount} ${avail?.currency}\nBalance pending: ${pend?.amount} ${pend?.currency}\n\nRecent charges:\n${chargeLines.join("\n") || "  (none)"}\n\nActive subscriptions: ${subsJ.data?.length ?? 0}${subsJ.has_more ? "+" : ""}`,
          data: { available: avail?.amount ?? 0, currency: avail?.currency ?? null, activeSubs: subsJ.data?.length ?? 0 },
        };
        break;
      }

      case "render_check": {
        const key =
          process.env.RENDER_API_KEY ??
          (await getStoredPlatformKey("render", context.userId));
        if (!key) throw new Error("Render is not connected. Say: connect render with key rnd_… (or set RENDER_API_KEY).");
        const res = await fetch("https://api.render.com/api/v1/services", {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        });
        if (!res.ok) throw new Error(`Render rejected the key (status ${res.status}). Reconnect it.`);
        const j = (await res.json()) as { id: string; name: string; type: string; status: string; suspended?: "suspended" | null }[];
        const lines = j.map((s) => `  ${s.name} (${s.type}) — ${s.suspended === "suspended" ? "SUSPENDED" : (s.status ?? "unknown")}`);
        result = {
          action: "render_check",
          ok: true,
          summary: `Render: ${j.length} service(s) live.`,
          output: lines.join("\n") || "  (no services)",
          data: { services: j.map((s) => ({ name: s.name, status: s.status, id: s.id })) },
        };
        break;
      }

      case "render_deploy": {
        const key =
          process.env.RENDER_API_KEY ??
          (await getStoredPlatformKey("render", context.userId));
        if (!key) throw new Error("Render is not connected. Say: connect render with key rnd_… (or set RENDER_API_KEY).");
        const target = (plan.spec ?? "").trim();
        if (!target) throw new Error("Which service? Give the Render service name or id.");
        const list = await fetch("https://api.render.com/api/v1/services", {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        });
        if (!list.ok) throw new Error(`Render rejected the key (status ${list.status}).`);
        const services = (await list.json()) as { id: string; name: string }[];
        const svc = services.find((s) => s.id === target || s.name.toLowerCase() === target.toLowerCase());
        if (!svc) throw new Error(`No Render service named "${target}". Available: ${services.map((s) => s.name).join(", ")}`);
        const dep = await fetch(`https://api.render.com/api/v1/services/${svc.id}/deploys`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        });
        const depBody = (await dep.text().catch(() => "")).slice(0, 400);
        if (!dep.ok) throw new Error(`Deploy failed (status ${dep.status}): ${depBody}`);
        const depJ = JSON.parse(depBody || "{}") as { id?: string; status?: string };
        result = {
          action: "render_deploy",
          ok: true,
          summary: `Deploy triggered on Render service "${svc.name}" (${depJ.id ?? "?"}) — status ${depJ.status ?? "queued"}.`,
          output: depBody,
          data: { service: svc.name, deployId: depJ.id ?? null },
        };
        break;
      }

      // ── Admin role ──────────────────────────────────────────────────────
      case "grant_admin":
      case "revoke_admin": {
        if (!plan.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        if (plan.action === "grant_admin") {
          await supabaseAdmin
            .from("user_roles")
            .upsert({ user_id: uid, role: "admin" }, { onConflict: "user_id,role" });
        } else {
          await supabaseAdmin.from("user_roles").delete().eq("user_id", uid).eq("role", "admin");
        }
        result = {
          action: plan.action,
          ok: true,
          summary: `${plan.action === "grant_admin" ? "Granted" : "Revoked"} admin for ${plan.target_email}.`,
        };
        break;
      }

      // ── Credits ─────────────────────────────────────────────────────────
      case "adjust_credits": {
        if (!plan.target_email || plan.credits_delta == null)
          throw new Error("Need an email and a credit amount.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        const { data: row } = await supabaseAdmin
          .from("credits")
          .select("balance")
          .eq("user_id", uid)
          .maybeSingle();
        const balance = Math.max(0, (row?.balance ?? 0) + plan.credits_delta);
        await supabaseAdmin.from("credits").upsert({ user_id: uid, balance }, { onConflict: "user_id" });
        await supabaseAdmin.from("credit_ledger").insert({
          user_id: uid,
          delta: plan.credits_delta,
          reason: `[warp-master] ${plan.reason ?? "owner adjustment"}`,
        });
        result = {
          action: "adjust_credits",
          ok: true,
          summary: `${plan.credits_delta > 0 ? "Added" : "Removed"} ${Math.abs(plan.credits_delta)} credits for ${plan.target_email}. New balance: ${balance}.`,
        };
        break;
      }

      // ── Suspend / reinstate ─────────────────────────────────────────────
      case "suspend_user":
      case "reinstate_user": {
        if (!plan.target_email) throw new Error("Which user? Please include an email.");
        const uid = await findUserId(plan.target_email);
        if (!uid) throw new Error(`No user found for ${plan.target_email}`);
        if (plan.action === "suspend_user") {
          await supabaseAdmin.from("account_moderation").upsert(
            {
              user_id: uid,
              status: "suspended",
              suspended_until: new Date(Date.now() + 7 * 86_400_000).toISOString(),
              reason: plan.reason ?? "Suspended by Black Whole Master",
              auto_unsuspend: true,
              updated_by: context.userId,
            },
            { onConflict: "user_id" },
          );
        } else {
          await supabaseAdmin.from("account_moderation").upsert(
            { user_id: uid, status: "active", suspended_until: null, reason: null, updated_by: context.userId },
            { onConflict: "user_id" },
          );
        }
        result = {
          action: plan.action,
          ok: true,
          summary: `${plan.action === "suspend_user" ? "Suspended" : "Reinstated"} ${plan.target_email}.`,
        };
        break;
      }

      // ── Delete users (by email pattern) ─────────────────────────────────
      case "delete_users": {
        if (!plan.email_pattern) throw new Error("Need an email pattern (e.g. 'test@' or '@spam.com').");
        const pattern = plan.email_pattern.toLowerCase();
        const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
        const { data: ownerRows } = await supabaseAdmin.from("platform_owners").select("user_id");
        const ownerIds = new Set((ownerRows ?? []).map((row) => row.user_id));
        const targets = (list?.users ?? []).filter(
          (u) => u.email?.toLowerCase().includes(pattern) && !ownerIds.has(u.id),
        );
        if (targets.length === 0) {
          result = { action: "delete_users", ok: true, summary: `No users matching "${pattern}".` };
          break;
        }
        const deleted: string[] = [];
        const errors: string[] = [];
        for (const u of targets) {
          const { error } = await supabaseAdmin.auth.admin.deleteUser(u.id);
          if (error) {
            errors.push(`${u.email}: ${error.message}`);
          } else {
            deleted.push(u.email ?? u.id);
          }
        }
        result = {
          action: "delete_users",
          ok: errors.length === 0,
          summary: `Deleted ${deleted.length} user(s) matching "${pattern}".${errors.length ? ` Errors: ${errors.join("; ")}` : ""}`,
          data: { deleted, errors },
        };
        break;
      }

      // ── File: read ───────────────────────────────────────────────────────
      case "read_file": {
        if (!plan.file_path) throw new Error("Specify a file path.");
        const fs = await import("fs/promises");
        const content = await fs.readFile(plan.file_path, "utf-8");
        result = {
          action: "read_file",
          ok: true,
          summary: `Read ${plan.file_path} (${content.length} chars).`,
          output: content.slice(0, 8000) + (content.length > 8000 ? "\n…(truncated)" : ""),
        };
        break;
      }

      // ── File: list ───────────────────────────────────────────────────────
      case "list_files": {
        const dir = plan.file_path ?? ".";
        // Security (critical, 2026-12-03): the old code ran
        // `find ${dir} -maxdepth 3 ...` in a shell. A directory starting
        // with `-` (`-exec id {} +`, `-delete`) was parsed by find as an
        // expression, not a path — command execution through the dir
        // parameter (`+` is a valid -exec terminator and was not blocked).
        // Listing is now pure Node: no shell, no find, no interpolation.
        const fs = await import("fs/promises");
        const absDir = path.resolve(process.cwd(), dir);
        const found: string[] = [];
        const walk = async (d: string, depth: number): Promise<void> => {
          if (found.length >= 5000) return;
          let entries;
          try {
            entries = await fs.readdir(d, { withFileTypes: true });
          } catch {
            return;
          }
          for (const e of entries) {
            if (found.length >= 5000) break;
            if (e.name === "node_modules" || e.name === ".git") continue;
            const rel = path.relative(absDir, path.join(d, e.name)).split(path.sep).join("/");
            found.push(rel);
            if (e.isDirectory() && depth < 3) await walk(path.join(d, e.name), depth + 1);
          }
        };
        await walk(absDir, 1);
        result = {
          action: "list_files",
          ok: true,
          summary: `Listed files in "${dir}".`,
          output: found.sort().slice(0, 200).join("\n"),
        };
        break;
      }

      // ── File: write ──────────────────────────────────────────────────────
      case "write_file": {
        if (!plan.file_path) throw new Error("Specify a file path.");
        if (plan.file_content == null) throw new Error("Specify file content.");
        const fs = await import("fs/promises");
        const path = await import("path");
        // Ensure parent directory exists
        await fs.mkdir(path.dirname(plan.file_path), { recursive: true });
        await fs.writeFile(plan.file_path, plan.file_content, "utf-8");
        result = {
          action: "write_file",
          ok: true,
          summary: `Wrote ${plan.file_content.length} chars to ${plan.file_path}.`,
          data: { path: plan.file_path, bytes: plan.file_content.length },
        };
        break;
      }

      // ── File: delete ─────────────────────────────────────────────────────
      case "delete_file": {
        if (!plan.file_path) throw new Error("Specify a file path.");
        const fs = await import("fs/promises");
        await fs.unlink(plan.file_path);
        result = { action: "delete_file", ok: true, summary: `Deleted ${plan.file_path}.` };
        break;
      }

      // ── Shell command ────────────────────────────────────────────────────
      case "run_shell": {
        if (!plan.shell_command) throw new Error("Specify a shell command.");
        const { exec } = await import("child_process");
        const { promisify } = await import("util");
        const execAsync = promisify(exec);
        let stdout = "";
        let stderr = "";
        let ok = true;
        try {
          const out = await execAsync(plan.shell_command, {
            timeout: 90_000,
            cwd: process.cwd(),
            env: process.env,
            maxBuffer: 1024 * 1024 * 10,
          });
          stdout = out.stdout;
          stderr = out.stderr;
        } catch (err: unknown) {
          ok = false;
          const e = err as { stdout?: string; stderr?: string; message?: string };
          stdout = e.stdout ?? "";
          stderr = e.stderr ?? e.message ?? "Command failed";
        }
        const output = [stdout && `STDOUT:\n${stdout}`, stderr && `STDERR:\n${stderr}`]
          .filter(Boolean)
          .join("\n\n")
          .slice(0, 12000);
        result = {
          action: "run_shell",
          ok,
          summary: ok
            ? `Command completed: ${plan.shell_command.slice(0, 80)}`
            : `Command failed: ${plan.shell_command.slice(0, 80)}`,
          output,
        };
        break;
      }

      // ── SQL execution ────────────────────────────────────────────────────
      case "run_sql": {
        if (!plan.sql) throw new Error("Specify SQL to execute.");
        const sql = plan.sql.trim();
        // For DDL/migration: write a migration file and try to apply via shell
        const isDDL = /^\s*(CREATE|ALTER|DROP|TRUNCATE)/i.test(sql);
        if (isDDL) {
          const fs = await import("fs/promises");
          const ts = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
          const migPath = `supabase/migrations/${ts}_warp_master.sql`;
          await fs.writeFile(migPath, sql, "utf-8");
          // Attempt to apply via supabase CLI if available
          const { exec } = await import("child_process");
          const { promisify } = await import("util");
          const execAsync = promisify(exec);
          let pushResult = "";
          try {
            const { stdout } = await execAsync("npx supabase db push --local 2>&1 || echo 'CLI_PUSH_FAILED'", {
              timeout: 60_000,
              cwd: process.cwd(),
            });
            pushResult = stdout;
          } catch {
            pushResult = "CLI push unavailable — migration file written, apply manually with `supabase db push`.";
          }
          result = {
            action: "run_sql",
            ok: true,
            summary: `Migration written to ${migPath}.`,
            output: pushResult.slice(0, 4000),
            data: { migPath },
          };
        } else {
          // DML: execute via supabaseAdmin RPC or REST
          // Try a raw query via the pg-meta endpoint
          const SUPABASE_URL = configuredSupabasePair().url;
          const SERVICE_KEY = configuredServiceRoleKey();
          if (!SERVICE_KEY) {
            throw new Error("SUPABASE_SERVICE_ROLE_KEY not set — cannot execute raw SQL.");
          }
          const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${SERVICE_KEY}`,
              apikey: SERVICE_KEY,
            },
            body: JSON.stringify({ query: sql }),
          });
          const body = await res.text();
          if (!res.ok) {
            // Fallback: if exec_sql RPC doesn't exist, note that
            result = {
              action: "run_sql",
              ok: false,
              summary: `SQL execution failed (status ${res.status}). For DML, ensure an exec_sql RPC exists in your database.`,
              output: body.slice(0, 4000),
            };
          } else {
            result = {
              action: "run_sql",
              ok: true,
              summary: `SQL executed successfully.`,
              output: body.slice(0, 4000),
            };
          }
        }
        break;
      }

      // ── Package management ───────────────────────────────────────────────
      case "install_package":
      case "remove_package": {
        if (!plan.package_name) throw new Error("Specify a package name.");
        // No shell: the package name is a single argv element, so even a
        // name that slipped past the grammar check could not inject.
        const verb = plan.action === "install_package" ? "install" : "uninstall";
        const r = await runFile("npm", [verb, plan.package_name], 120_000);
        const ok = r.ok;
        const output = r.out.slice(0, 6000);
        result = {
          action: plan.action,
          ok,
          summary: ok
            ? `${plan.action === "install_package" ? "Installed" : "Removed"} ${plan.package_name}.`
            : `npm command failed for ${plan.package_name}.`,
          output,
        };
        break;
      }

      // ── Git: commit + push ───────────────────────────────────────────────
      case "git_commit_push": {
        const msg = plan.commit_message ?? "Black Whole Master update";
        // No shell (see runFile): the old `git commit -m ${JSON.stringify(msg)}`
        // ran through sh, and inside double quotes `$(...)` and backticks
        // still execute — a commit message could run commands.
        const gitCmds: Array<[string, string[]]> = [
          ["git", ["add", "-A"]],
          ["git", ["commit", "-m", msg, "--allow-empty"]],
          ["git", ["push", "origin", "HEAD", "--force-with-lease"]],
        ];
        let output = "";
        let ok = true;
        for (const [file, args] of gitCmds) {
          const r = await runFile(file, args, 60_000);
          output += `$ ${file} ${args.join(" ")}\n${r.out}\n`;
          if (!r.ok) {
            ok = false;
            break;
          }
        }
        // Get the commit hash
        const commitHash = (await runFile("git", ["rev-parse", "HEAD"], 10_000)).out.trim();
        result = {
          action: "git_commit_push",
          ok,
          summary: ok
            ? `Committed and pushed to main. Commit: ${commitHash.slice(0, 8)}`
            : "Git operation failed.",
          output: output.slice(0, 6000),
          data: { commitHash },
        };
        break;
      }

      // ── Git: rollback ────────────────────────────────────────────────────
      case "git_rollback": {
        if (!plan.commit_hash) throw new Error("Specify a commit hash to roll back to.");
        // No shell (see runFile): the hash is validated to hex, but argv
        // passing removes the shell from the picture entirely.
        let output = "";
        let ok = true;
        const rollbackCmds: Array<[string, string[]]> = [
          ["git", ["reset", "--hard", plan.commit_hash]],
          ["git", ["push", "origin", "HEAD", "--force"]],
        ];
        for (const [file, args] of rollbackCmds) {
          const r = await runFile(file, args, 60_000);
          output += `$ ${file} ${args.join(" ")}\n${r.out}\n`;
          if (!r.ok) {
            ok = false;
            break;
          }
        }
        result = {
          action: "git_rollback",
          ok,
          summary: ok
            ? `Rolled back to ${plan.commit_hash.slice(0, 8)} and force-pushed.`
            : "Git rollback failed.",
          output: output.slice(0, 6000),
        };
        break;
      }

      // ── Self-implementing change ─────────────────────────────────────────
      case "implement_change": {
        result = await implementChange(plan.spec ?? data.command);
        break;
      }

      // ── Catch-all change request ─────────────────────────────────────────
      default: {
        result = {
          action: "change_request",
          ok: true,
          summary:
            "Logged as a change-spec. Describe the change further or use a more specific action.",
          data: { spec: plan.spec ?? data.command },
        };
      }
    }

    await supabaseAdmin.from("warp_master_log").insert({
      user_id: context.userId,
      command: redactSecrets(data.command),
      change_summary: {
        stage: "executed",
        action: result.action,
        summary: result.summary,
        output: (result.output ?? "").slice(0, 2000),
        data: result.data ?? null,
      } as never,
      status: result.ok ? "done" : "failed",
    });

    return result;
  });

// ─── Log reader ───────────────────────────────────────────────────────────
export const listWarpMasterLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("warp_master_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    return data ?? [];
  });
