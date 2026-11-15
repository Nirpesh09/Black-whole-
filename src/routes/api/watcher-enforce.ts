// ---------------------------------------------------------------------------
// POST /api/watcher-enforce — the watcher's own enforcement pass.
//
// The chat gate bans in the moment. This is the sweep: it reads what happened
// across the app in the last day — abuse warnings, user-filed reports, and the
// language inside projects — and bans anyone who has crossed the line, so a
// user cannot behave badly everywhere except inside a chat box.
//
// Auth: x-watch-secret (the same secret the site crawler uses), so it can be
// called by cron, by the watcher UI, or by hand.
// ---------------------------------------------------------------------------
import { createFileRoute } from "@tanstack/react-router";
import { ok, err } from "@/lib/api";
import { classify, banUser, moderationFor } from "@/lib/moderation.server";

type Finding = {
  userId: string;
  email?: string | null;
  reason: string;
  evidence: string;
  source: "warning" | "report" | "project";
};

export const Route = createFileRoute("/api/watcher-enforce")({
  server: {
    handlers: {
      // No GET: this endpoint changes state (it bans people). A browser or a
      // crawler opening the URL must be told the method is wrong instead of
      // being served the SPA, which looked like a working page and hid the 401.
      GET: () => err("method_not_allowed", "Method GET is not allowed. POST with x-watch-secret.", 405),
      POST: async ({ request }: { request: Request }) => {
        const expected = process.env.WATCH_SECRET ?? process.env.ROUTER_CHECK_SECRET ?? null;
        if (!expected) return err("not_configured", "No WATCH_SECRET configured.", 503);
        if (request.headers.get("x-watch-secret") !== expected) {
          return err("unauthorized", "Bad or missing x-watch-secret.", 401);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const findings: Finding[] = [];

        // 1) Abuse warnings logged by the chat gate.
        const { data: warnings } = await supabaseAdmin
          .from("activity_log")
          .select("user_id, action_type, metadata, created_at")
          .eq("action_type", "moderation_warning")
          .gte("created_at", since)
          .limit(500);

        const perUser = new Map<string, number>();
        for (const w of warnings ?? []) {
          const uid = (w as { user_id?: string }).user_id;
          if (!uid) continue;
          perUser.set(uid, (perUser.get(uid) ?? 0) + 1);
        }
        for (const [userId, count] of perUser) {
          if (count >= 3) {
            findings.push({
              userId,
              reason: `${count} abuse warnings in 24 hours`,
              evidence: `activity_log: ${count} moderation_warning rows`,
              source: "warning",
            });
          }
        }

        // 2) User-filed reports that themselves contain abuse.
        const { data: reports } = await supabaseAdmin
          .from("issue_reports")
          .select("user_id, message, created_at")
          .gte("created_at", since)
          .limit(300)
          .then((r) => r, () => ({ data: null }));

        for (const r of (reports ?? []) as Array<{ user_id?: string; message?: string }>) {
          if (!r.user_id || !r.message) continue;
          const verdict = classify(r.message);
          if (verdict.severity === "severe" || verdict.severity === "high") {
            findings.push({
              userId: r.user_id,
              reason: verdict.reason ?? "Abuse in a filed report",
              evidence: `issue_reports: ${verdict.matched ?? ""}`.slice(0, 200),
              source: "report",
            });
          }
        }

        // 3) Project names and prompts — an abuse surface nobody was watching.
        const { data: projects } = await supabaseAdmin
          .from("projects")
          .select("user_id, name, prompt")
          .gte("created_at", since)
          .limit(300);
        for (const p of (projects ?? []) as Array<{ user_id?: string; name?: string; prompt?: string }>) {
          if (!p.user_id) continue;
          const text = `${p.name ?? ""} ${p.prompt ?? ""}`.trim();
          if (!text) continue;
          const verdict = classify(text);
          if (verdict.severity === "severe" || verdict.severity === "high") {
            findings.push({
              userId: p.user_id,
              reason: verdict.reason ?? "Abuse in project content",
              evidence: `projects: ${verdict.matched ?? ""}`.slice(0, 200),
              source: "project",
            });
          }
        }

        // 4) Act. One ban per user, first finding wins; already-banned users are
        //    reported as skipped so a repeated sweep is harmless.
        const banned: Array<{ userId: string; reason: string }> = [];
        const skipped: Array<{ userId: string; why: string }> = [];
        const seen = new Set<string>();

        for (const f of findings) {
          if (seen.has(f.userId)) continue;
          seen.add(f.userId);
          const current = await moderationFor(supabaseAdmin, f.userId);
          if (current?.status === "banned") {
            skipped.push({ userId: f.userId, why: "already banned" });
            continue;
          }
          const result = await banUser({
            userId: f.userId,
            reason: f.reason,
            by: "watcher",
            evidence: f.evidence,
          });
          if (result.ok) banned.push({ userId: f.userId, reason: f.reason });
          else skipped.push({ userId: f.userId, why: result.error ?? "failed" });
        }

        return ok({
          checkedAt: new Date().toISOString(),
          windowHours: 24,
          findings: findings.length,
          banned,
          skipped,
        });
      },
    },
  },
});
