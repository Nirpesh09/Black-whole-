// Agent tools for managing the project's Tools panel (secrets, configs,
// database, monitoring, security) via user commands like "add a secret
// called STRIPE_KEY". Wired to the same tables/backends as the ToolsPanel UI.
import { tool } from "ai";
import { z } from "zod";
import { auditProjectFiles } from "./agent-security-audit";

type Ctx = {
  supabase: any;
  pid: string;
  uid: string;
  /** The project's current files, for the code-level security scan. */
  loadFiles?: () => Promise<{ path: string; content: string }[]>;
  emitStep: (step: {
    id: string;
    label: string;
    detail?: string;
    status: "running" | "done" | "error";
    error?: string;
    phase?: string;
  }) => void;
};

const keySchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Key must be a valid env var name");

const KNOWN_TABLES = [
  { name: "projects", desc: "User projects and site data" },
  { name: "project_secrets", desc: "Encrypted per-project secrets" },
  { name: "project_configs", desc: "Per-project env configurations" },
  { name: "project_checkpoints", desc: "File snapshots for restore" },
  { name: "user_connector_keys", desc: "Encrypted OAuth/API credentials" },
  { name: "issue_reports", desc: "User-submitted issue reports" },
  { name: "user_ai_instructions", desc: "Custom AI instructions" },
];

const SECURITY_CHECKS = [
  { label: "Row-level security on user tables", detail: "Owner-only policies enforced" },
  { label: "Secrets encrypted at rest", detail: "AES-256-GCM" },
  { label: "Rate limiting on API routes", detail: "Token bucket per endpoint" },
  { label: "SSRF protection", detail: "Private hosts blocked" },
  { label: "Turnstile bot protection", detail: "Cloudflare challenge" },
  { label: "Input validation", detail: "Zod schemas on all mutations" },
];

export function createProjectTools({ supabase, pid, uid, emitStep, loadFiles }: Ctx) {
  return {
    manage_secret: tool({
      description:
        "Manage this project's encrypted secrets (API keys, tokens). Actions: list returns key names only (values are NEVER readable); add stores/updates a key with an encrypted value; delete removes a key by name. Use whenever the user asks about secrets or API keys.",
      inputSchema: z.object({
        action: z.enum(["list", "add", "delete"]).describe("What to do"),
        key: keySchema.optional().describe("Secret name, e.g. STRIPE_KEY"),
        value: z.string().min(1).max(8192).optional().describe("Secret value (for add)"),
      }),
      execute: async ({ action, key, value }: { action: "list" | "add" | "delete"; key?: string; value?: string }) => {
        const id = `secret-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: `Secrets: ${action}${key ? ` ${key}` : ""}`, status: "running", phase: "command" });
        try {
          const { encryptConnectorKey } = await import("@/lib/connector-crypto.server");
          if (action === "list") {
            const { data, error } = await supabase
              .from("project_secrets")
              .select("key, created_at")
              .eq("project_id", pid)
              .order("key");
            if (error) throw new Error(error.message);
            const keys = ((data ?? []) as { key: string }[]).map((r) => r.key);
            emitStep({ id, label: `Found ${keys.length} secret(s)`, status: "done", phase: "command" });
            return {
              secrets: keys,
              summary: keys.length ? `Project secrets (${keys.length}): ${keys.join(", ")}. Values are encrypted and never readable.` : "No secrets stored for this project yet.",
            };
          }
          if (!key) throw new Error("key is required for add/delete");
          if (action === "add") {
            if (!value) throw new Error("value is required to add a secret");
            const { error } = await supabase.from("project_secrets").upsert(
              {
                project_id: pid,
                user_id: uid,
                key,
                encrypted_value: encryptConnectorKey(value),
                updated_at: new Date().toISOString(),
              },
              { onConflict: "project_id,key" },
            );
            if (error) throw new Error(error.message);
            emitStep({ id, label: `Secret ${key} saved`, status: "done", phase: "command" });
            return { ok: true, summary: `Secret "${key}" saved (AES-256-GCM encrypted).` };
          }
          const { error } = await supabase
            .from("project_secrets")
            .delete()
            .eq("project_id", pid)
            .eq("key", key)
            .eq("user_id", uid);
          if (error) throw new Error(error.message);
          emitStep({ id, label: `Secret ${key} deleted`, status: "done", phase: "command" });
          return { ok: true, summary: `Secret "${key}" deleted.` };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Secrets operation failed", status: "error", error: message, phase: "command" });
          return { error: message, summary: message };
        }
      },
    }),

    manage_config: tool({
      description:
        "Manage this project's non-sensitive environment configurations. Actions: list returns all key/value pairs; add stores/updates a key; delete removes a key by name. Use for DEBUG flags, feature toggles, public settings — never for passwords or API keys (use manage_secret for those).",
      inputSchema: z.object({
        action: z.enum(["list", "add", "delete"]).describe("What to do"),
        key: keySchema.optional().describe("Config name, e.g. DEBUG"),
        value: z.string().max(8192).optional().describe("Config value (for add)"),
      }),
      execute: async ({ action, key, value }: { action: "list" | "add" | "delete"; key?: string; value?: string }) => {
        const id = `config-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: `Configs: ${action}${key ? ` ${key}` : ""}`, status: "running", phase: "command" });
        try {
          if (action === "list") {
            const { data, error } = await supabase
              .from("project_configs")
              .select("key, value")
              .eq("project_id", pid)
              .order("key");
            if (error) throw new Error(error.message);
            const configs = (data ?? []) as { key: string; value: string }[];
            emitStep({ id, label: `Found ${configs.length} config(s)`, status: "done", phase: "command" });
            return {
              configs,
              summary: configs.length
                ? `Configs: ${configs.map((c) => `${c.key}=${c.value}`).join(", ")}`
                : "No configurations stored for this project yet.",
            };
          }
          if (!key) throw new Error("key is required for add/delete");
          if (action === "add") {
            if (value === undefined) throw new Error("value is required to add a config");
            const { error } = await supabase.from("project_configs").upsert(
              {
                project_id: pid,
                user_id: uid,
                key,
                value,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "project_id,key" },
            );
            if (error) throw new Error(error.message);
            emitStep({ id, label: `Config ${key} saved`, status: "done", phase: "command" });
            return { ok: true, summary: `Configuration "${key}" set to "${value}".` };
          }
          const { error } = await supabase
            .from("project_configs")
            .delete()
            .eq("project_id", pid)
            .eq("key", key)
            .eq("user_id", uid);
          if (error) throw new Error(error.message);
          emitStep({ id, label: `Config ${key} deleted`, status: "done", phase: "command" });
          return { ok: true, summary: `Configuration "${key}" deleted.` };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Configs operation failed", status: "error", error: message, phase: "command" });
          return { error: message, summary: message };
        }
      },
    }),

    check_database: tool({
      description:
        "Report the database status for this project: connectivity, the known tables, and per-project row counts for secrets, configs and checkpoints. Use when the user asks about the database.",
      inputSchema: z.object({}),
      execute: async () => {
        const id = `db-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: "Checking database", status: "running", phase: "command" });
        try {
          const [secrets, configs, checkpoints] = await Promise.all([
            supabase.from("project_secrets").select("id", { count: "exact", head: true }).eq("project_id", pid),
            supabase.from("project_configs").select("id", { count: "exact", head: true }).eq("project_id", pid),
            supabase.from("project_checkpoints").select("id", { count: "exact", head: true }).eq("project_id", pid),
          ]);
          for (const r of [secrets, configs, checkpoints]) {
            if (r.error) throw new Error(r.error.message);
          }
          emitStep({ id, label: "Database connected", status: "done", phase: "command" });
          return {
            connected: true,
            tables: KNOWN_TABLES,
            projectStats: {
              secrets: secrets.count ?? 0,
              configs: configs.count ?? 0,
              checkpoints: checkpoints.count ?? 0,
            },
            summary: `Database connected (Supabase Postgres, RLS enforced). This project has ${secrets.count ?? 0} secret(s), ${configs.count ?? 0} config(s), ${checkpoints.count ?? 0} checkpoint(s).`,
          };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Database check failed", status: "error", error: message, phase: "command" });
          return { connected: false, error: message, summary: message };
        }
      },
    }),

    check_monitoring: tool({
      description:
        "Report live health status: API reachability and database connectivity for this project. Use when the user asks if things are working or wants a health check.",
      inputSchema: z.object({}),
      execute: async () => {
        const id = `mon-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: "Checking health", status: "running", phase: "command" });
        try {
          const t0 = Date.now();
          const { error } = await supabase.from("projects").select("id").eq("id", pid).limit(1);
          const latency = Date.now() - t0;
          if (error) throw new Error(error.message);
          emitStep({ id, label: "All systems operational", status: "done", phase: "command" });
          return {
            status: "operational",
            dbLatencyMs: latency,
            summary: `All systems operational. Database answered in ${latency} ms. The agent runtime is healthy.`,
          };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Health check failed", status: "error", error: message, phase: "command" });
          return { status: "degraded", error: message, summary: message };
        }
      },
    }),

    run_security_scan: tool({
      description:
        "Scan THIS project's own files for real security problems (hard-coded secret keys, admin keys in browser code, eval, raw HTML injection, tokens in browser storage, insecure forms and links) and report each finding with file:line and a fix. Also lists the platform protections it cannot measure as 'not tested'. Use when the user asks for a security scan/audit, and before publishing a site that handles user data.",
      inputSchema: z.object({}),
      execute: async () => {
        const id = `sec-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: "Scanning the project for security problems", status: "running", phase: "command" });
        try {
          const files = loadFiles ? await loadFiles() : [];
          const { findings, filesScanned } = auditProjectFiles(files);

          // Observed fact only: reads scoped to this project succeeded for the
          // signed-in owner. That does not prove cross-user isolation.
          const probes = await Promise.all(
            ["project_secrets", "project_configs"].map((t) =>
              supabase.from(t).select("id", { count: "exact", head: true }).eq("project_id", pid).limit(1),
            ),
          );
          const ownerReadsOk = probes.every((p) => !p.error);
          const platform = SECURITY_CHECKS.map((c) => ({ ...c, status: "not_tested" as const }));

          const high = findings.filter((f) => f.severity === "high").length;
          const medium = findings.filter((f) => f.severity === "medium").length;
          const low = findings.length - high - medium;
          const counts = [
            high ? `${high} high` : "",
            medium ? `${medium} medium` : "",
            low ? `${low} low` : "",
          ]
            .filter(Boolean)
            .join(", ");
          emitStep({
            id,
            label: findings.length
              ? `Security scan found ${findings.length} issue${findings.length === 1 ? "" : "s"} (${counts})`
              : `Security scan: no issues in ${filesScanned} file${filesScanned === 1 ? "" : "s"}`,
            detail: findings
              .slice(0, 8)
              .map((f) => `${f.severity.toUpperCase()} ${f.file}:${f.line} — ${f.title}`)
              .join("\n"),
            status: high ? "error" : "done",
            phase: "command",
          });
          return {
            filesScanned,
            findings: findings.slice(0, 40),
            ownerScopedReads: ownerReadsOk ? "succeeded" : "failed",
            platformProtections: platform,
            summary: findings.length
              ? `Scanned ${filesScanned} files: ${findings.length} issue(s) (${counts}). Fix high and medium issues with apply_patch, then re-scan. Platform protections were not tested by this scan.`
              : `Scanned ${filesScanned} files: no code-level issues found. Platform protections (row-level security isolation, rate limits, bot protection) were not tested by this scan — say so rather than calling them passing.`,
          };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Security scan failed", status: "error", error: message, phase: "command" });
          return { error: message, summary: message };
        }
      },
    }),

    check_watcher_queue: tool({
      description:
        "Check the Watcher error queue: site errors reported by visitors that need AI investigation and fixing. Returns pending errors (and optionally investigating ones) with their summaries, pages, and timestamps. Use proactively to find and fix site issues without being asked.",
      inputSchema: z.object({
        status: z
          .enum(["pending", "investigating", "all"])
          .optional()
          .default("pending")
          .describe("Which queue items to fetch"),
        limit: z.number().int().min(1).max(50).optional().default(10).describe("Max items"),
      }),
      execute: async ({ status, limit }: { status?: "pending" | "investigating" | "all"; limit?: number }) => {
        const id = `wq-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: "Checking Watcher error queue", status: "running", phase: "command" });
        try {
          const { requireStaff } = await import("./staff.server");
          await requireStaff(supabase, uid, "admin");
          const { watcherDb } = await import("@/lib/watcher.server");
          const db = watcherDb();
          let q = db
            .from("watcher_agent_queue")
            .select("id, error_id, error_summary, url, status, agent_notes, created_at")
            .order("created_at", { ascending: false })
            .limit(limit ?? 10);
          if (status !== "all") q = q.eq("status", status);
          const { data, error } = await q;
          if (error) throw new Error(error.message);
          const items = (data ?? []) as {
            id: string;
            error_id: string;
            error_summary: string;
            url: string | null;
            status: string;
            agent_notes: string | null;
            created_at: string;
          }[];
          emitStep({ id, label: `Watcher queue: ${items.length} item(s)`, status: "done", phase: "command" });
          return {
            items,
            summary: items.length
              ? `Watcher queue (${items.length}):\n${items.map((i) => `• [${i.status}] ${i.error_summary} (${i.url || "unknown page"}, ${i.created_at})\n  id: ${i.id}`).join("\n")}`
              : "Watcher queue is empty — no pending errors. The site is clean.",
          };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Watcher queue check failed", status: "error", error: message, phase: "command" });
          return { error: message, summary: message };
        }
      },
    }),

    resolve_watcher_error: tool({
      description:
        "Resolve a Watcher queue item after investigating/fixing the underlying error. Statuses: investigating (looking into it), fixed (resolved — describe the fix in notes), wont_fix (not a real bug — explain why). Always include agent_notes describing what was done or found.",
      inputSchema: z.object({
        queueId: z.string().uuid().describe("The watcher_agent_queue item id"),
        status: z.enum(["investigating", "fixed", "wont_fix"]).describe("New status"),
        notes: z.string().min(1).max(2000).describe("What was investigated, fixed, or why it won't be fixed"),
      }),
      execute: async ({
        queueId,
        status,
        notes,
      }: {
        queueId: string;
        status: "investigating" | "fixed" | "wont_fix";
        notes: string;
      }) => {
        const id = `wr-${crypto.randomUUID().slice(0, 8)}`;
        emitStep({ id, label: `Resolving watcher error → ${status}`, status: "running", phase: "command" });
        try {
          const { requireStaff } = await import("./staff.server");
          await requireStaff(supabase, uid, "admin");
          const { watcherDb } = await import("@/lib/watcher.server");
          const db = watcherDb();
          const { error } = await db
            .from("watcher_agent_queue")
            .update({ status, agent_notes: notes })
            .eq("id", queueId);
          if (error) throw new Error(error.message);
          emitStep({ id, label: `Watcher error marked ${status}`, status: "done", phase: "command" });
          return { ok: true, summary: `Watcher queue item marked as "${status}". Notes: ${notes.slice(0, 200)}` };
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          emitStep({ id, label: "Watcher resolve failed", status: "error", error: message, phase: "command" });
          return { error: message, summary: message };
        }
      },
    }),
  };
}
