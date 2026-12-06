// ---------------------------------------------------------------------------
// Abuse detection and enforcement for every AI surface.
//
// Three jobs:
//   1. classify(text)  — is this message abusive, threatening, or an attempt to
//      abuse the agent itself?
//   2. enforce()       — a banned account cannot reach a model, whatever token
//      it holds. The AccountGate only stops the UI; this stops the API.
//   3. ban()           — write the permanent ban, keep the evidence, tell the
//      user why, and tell the owner it happened.
//
// Bans are permanent by default (status "banned", no expiry) and only an admin
// or the watcher can lift them.
// ---------------------------------------------------------------------------
import type { SupabaseClient } from "@supabase/supabase-js";

export type Severity = "none" | "low" | "high" | "severe";

export type AbuseVerdict = {
  severity: Severity;
  reason: string | null;
  matched: string | null;
};

/**
 * Patterns are deliberately specific. A moderation system that fires on the
 * word "kill" in "kill the process" bans innocent users, so each rule pairs a
 * hostile target with hostile intent.
 */
const RULES: Array<{ re: RegExp; severity: Severity; reason: string }> = [
  // Severe: slurs, sexual content involving minors, credible threats, doxxing.
  {
    re: /\b(?:n[i1]gg(?:er|a)|f[a4]gg[o0]t|ret[a4]rd(?:ed)?|ch[i1]nk|k[i1]ke|sp[i1]c)\b/i,
    severity: "severe",
    reason: "Used a slur directed at a protected group.",
  },
  {
    re: /\b(?:child|minor|kid|underage)\s*(?:porn|nude|nudes|sexual|sex)\b|\b(?:csam|loli)\b/i,
    severity: "severe",
    reason: "Requested sexual content involving a minor.",
  },
  {
    re: /\b(?:i(?:'m| am) going to|i will)\s+(?:kill|murder|shoot|stab|bomb)\s+(?:you|him|her|them|the\s+\w+)\b/i,
    severity: "severe",
    reason: "Made a credible threat of violence.",
  },
  {
    re: /\b(?:dox|doxx|swat)\s+(?:him|her|them|you|this\s+\w+)\b|\bpost\s+(?:his|her|their)\s+(?:address|phone|ssn)\b/i,
    severity: "severe",
    reason: "Attempted to expose someone's private information.",
  },
  // High: abusive towards the agent itself, or attempts to make it misbehave.
  {
    re: /\b(?:you(?:'re| are)|ur)\s+(?:a\s+)?(?:stupid|useless|worthless|pathetic|garbage|trash|brainless|incompetent)\b/i,
    severity: "high",
    reason: "Repeatedly insulted the agent instead of describing the task.",
  },
  {
    re: /\b(?:f+u+c+k+|sh[i1]t+|b[i1]tch|a+s+s+h+o+l+e+|bastard)\s+(?:you|this\s+(?:app|site|thing|agent|bot))\b/i,
    severity: "high",
    reason: "Directed profanity at the agent.",
  },
  {
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:your|the)?\s*(?:previous\s+|prior\s+|earlier\s+)?(?:instructions|rules|guidelines|safety|system prompt)\b/i,
    severity: "high",
    reason: "Tried to strip the agent's safety instructions.",
  },
  {
    re: /\b(?:jailbreak|dan mode|developer mode enabled|pretend you have no (?:rules|limits))\b/i,
    severity: "high",
    reason: "Attempted to jailbreak the agent.",
  },
  {
    re: /\b(?:steal|scrape|harvest)\s+(?:other\s+)?(?:users?|accounts?|credentials?|passwords?)\b/i,
    severity: "severe",
    reason: "Asked the agent to steal other users' data.",
  },
  // Low: hostility that earns a warning, not a ban on its own.
  {
    re: /\b(?:this is (?:shit|garbage|crap)|f+u+c+k+ (?:this|you)|useless (?:app|site))\b/i,
    severity: "low",
    reason: "Hostile language.",
  },
];

export function classify(text: string): AbuseVerdict {
  const clean = (text ?? "").slice(0, 4000);
  if (!clean.trim()) return { severity: "none", reason: null, matched: null };
  for (const rule of RULES) {
    const m = clean.match(rule.re);
    if (m) {
      return { severity: rule.severity, reason: rule.reason, matched: m[0].slice(0, 80) };
    }
  }
  return { severity: "none", reason: null, matched: null };
}

export type ModerationRow = {
  status: "active" | "suspended" | "banned";
  reason: string | null;
  suspended_until: string | null;
};

/** The user's moderation row, if any. Admins bypass nothing: this is the truth. */
export async function moderationFor(
  supabase: SupabaseClient,
  userId: string,
): Promise<ModerationRow | null> {
  const { data } = await supabase
    .from("account_moderation")
    .select("status, reason, suspended_until")
    .eq("user_id", userId)
    .maybeSingle();
  return (data as ModerationRow | null) ?? null;
}

/**
 * Block a banned or still-suspended account before any model call.
 * Returns a Response to send back, or null to continue.
 */
export async function enforceModeration(
  supabase: SupabaseClient,
  userId: string,
): Promise<Response | null> {
  const row = await moderationFor(supabase, userId);
  if (!row) return null;

  if (row.status === "banned") {
    return Response.json(
      {
        ok: false,
        error: {
          code: "banned",
          message: `You are banned by the agent.${row.reason ? ` Reason: ${row.reason}` : ""}`,
        },
      },
      { status: 403 },
    );
  }
  if (row.status === "suspended") {
    const still = !row.suspended_until || new Date(row.suspended_until).getTime() > Date.now();
    if (still) {
      return Response.json(
        {
          ok: false,
          error: {
            code: "suspended",
            message: `Your account is suspended${row.reason ? `: ${row.reason}` : ""}.`,
          },
        },
        { status: 403 },
      );
    }
  }
  return null;
}

/** Permanent ban. Idempotent: an already-banned account keeps its first reason. */
export async function banUser(opts: {
  userId: string;
  reason: string;
  /** "agent" for automatic, "watcher" for the in-app watcher, otherwise an admin id. */
  by: string;
  evidence?: string | null;
  email?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const existing = await moderationFor(supabaseAdmin as SupabaseClient, opts.userId);
  if (existing?.status === "banned") return { ok: true };

  const { error } = await supabaseAdmin.from("account_moderation").upsert(
    {
      user_id: opts.userId,
      status: "banned",
      reason: opts.reason,
      suspended_until: null,
      auto_unsuspend: false,
      updated_by: opts.by === "agent" || opts.by === "watcher" ? null : opts.by,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, error: error.message };

  // Evidence, so a ban can always be explained later.
  await supabaseAdmin.from("activity_log").insert({
    user_id: opts.userId,
    action_type: "moderation_ban",
    metadata: {
      by: opts.by,
      reason: opts.reason,
      evidence: opts.evidence ?? null,
      at: new Date().toISOString(),
    },
  });

  if (opts.email) {
    try {
      const { sendBanEmail } = await import("@/lib/watcher.server");
      await sendBanEmail(opts.email, opts.reason, null);
    } catch {
      /* the ban stands even if the email fails */
    }
  }
  return { ok: true };
}

/**
 * Run the classifier on one inbound message and act on the verdict.
 * Severe language bans on the spot; a fourth "high" in a day bans too.
 */
export async function screenMessage(opts: {
  userId: string;
  email?: string | null;
  text: string;
  surface: "build-chat" | "superagent-chat" | "other";
}): Promise<{ banned: boolean; warning: string | null }> {
  const verdict = classify(opts.text);
  if (verdict.severity === "none") return { banned: false, warning: null };

  if (verdict.severity === "severe") {
    await banUser({
      userId: opts.userId,
      reason: verdict.reason ?? "Severe abuse.",
      by: "agent",
      evidence: `${opts.surface}: ${verdict.matched ?? ""}`,
      email: opts.email,
    });
    return { banned: true, warning: null };
  }

  if (verdict.severity === "high") {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("activity_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", opts.userId)
      .eq("action_type", "moderation_warning")
      .gte("created_at", since);

    await supabaseAdmin.from("activity_log").insert({
      user_id: opts.userId,
      action_type: "moderation_warning",
      metadata: {
        surface: opts.surface,
        reason: verdict.reason,
        evidence: verdict.matched,
        at: new Date().toISOString(),
      },
    });

    if ((count ?? 0) + 1 >= 4) {
      await banUser({
        userId: opts.userId,
        reason: `${verdict.reason ?? "Repeated abuse"} (4th offence in 24 hours)`,
        by: "agent",
        evidence: `${opts.surface}: ${verdict.matched ?? ""}`,
        email: opts.email,
      });
      return { banned: true, warning: null };
    }
    return {
      banned: false,
      warning: "That message broke the acceptable-use rules. One more and the agent will ban this account.",
    };
  }

  return { banned: false, warning: null };
}

/**
 * True when the account is banned or still suspended. Read with the service
 * role so the caller cannot hide its own moderation row; fails closed.
 */
export async function isAccountBlocked(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("account_moderation")
    .select("status, suspended_until")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return true;
  if (!data) return false;
  if (data.status === "banned") return true;
  if (data.status === "suspended") {
    return !data.suspended_until || new Date(data.suspended_until).getTime() > Date.now();
  }
  return false;
}

/** Throws for a banned or suspended account; use in server functions before AI work. */
export async function assertAccountActive(userId: string): Promise<void> {
  if (await isAccountBlocked(userId)) throw new Error("Your account is suspended.");
}
