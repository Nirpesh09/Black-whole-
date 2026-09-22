import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * D2 — prompt suggestions derived strictly from this user's REAL recorded
 * behaviour (user_behavior_events + their own projects/messages). If there is
 * no real signal, nothing is returned — suggestions are never invented.
 */

export type Suggestion = { id: string; text: string; because: string };

const KEYWORDS: { match: RegExp; text: string; because: string }[] = [
  {
    match: /pricing|plan|tier|subscription/i,
    text: "Add a side-by-side pricing comparison table with a highlighted recommended plan and a monthly/yearly toggle.",
    because: "you keep working on pricing sections",
  },
  {
    match: /hero|landing|header|banner/i,
    text: "Rewrite the hero with a sharper headline, a supporting sentence and two clear buttons, then add a soft gradient backdrop.",
    because: "you have edited the hero area repeatedly",
  },
  {
    match: /contact|form|email/i,
    text: "Add a contact section with a validated form, an email address and expected response time.",
    because: "your recent work touched contact and forms",
  },
  {
    match: /blog|post|article|content/i,
    text: "Add a blog index with card previews, reading time and a tag filter.",
    because: "you have been building content pages",
  },
  {
    match: /dashboard|chart|stat|analytics/i,
    text: "Add a dashboard view with real metric cards and a 30-day activity chart pulled from live data.",
    because: "your projects lean towards dashboards",
  },
  {
    match: /mobile|responsive|phone/i,
    text: "Do a full mobile pass: fix tap target sizes, stack the layout under 640px and check every section on a phone width.",
    because: "you have raised mobile layout issues before",
  },
  {
    match: /dark|theme|colou?r/i,
    text: "Add a dark mode toggle that remembers the choice and keeps contrast accessible in both themes.",
    because: "you often adjust colours and themes",
  },
];

export const getSuggestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Suggestion[]> => {
    const [{ data: events }, { data: projects }, { data: messages }] = await Promise.all([
      context.supabase
        .from("user_behavior_events")
        .select("event_type, event_target, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(120),
      context.supabase
        .from("projects")
        .select("name, prompt, published, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(20),
      context.supabase
        .from("messages")
        .select("content, role, created_at")
        .eq("user_id", context.userId)
        .eq("role", "user")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    const corpus = [
      ...(events ?? []).map((e) => `${e.event_type} ${e.event_target ?? ""}`),
      ...(projects ?? []).map((p) => `${p.name} ${p.prompt ?? ""}`),
      ...(messages ?? []).map((m) => m.content ?? ""),
    ].join(" \n ");

    if (!corpus.trim()) return [];

    const out: Suggestion[] = [];
    for (const k of KEYWORDS) {
      const hits = corpus.match(new RegExp(k.match.source, "gi"))?.length ?? 0;
      if (hits >= 2) out.push({ id: k.match.source, text: k.text, because: k.because });
      if (out.length === 3) break;
    }

    // Real, specific follow-up: an unpublished project the user actually has.
    const draft = (projects ?? []).find((p) => !p.published);
    if (draft && out.length < 3) {
      out.push({
        id: "publish-draft",
        text: `Finish and publish "${draft.name}" — review the layout, fill in any placeholder text, then put it live.`,
        because: "this project of yours is still unpublished",
      });
    }

    return out;
  });
