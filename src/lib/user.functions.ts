import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const STARTUP_CREDITS = 10;
const DAILY_CREDITS = 5;

function today() {
  return new Date().toISOString().slice(0, 10);
}

// Ensures profile + credits exist, grants startup bonus once, and tops up daily credits.
export const ensureUserSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId, claims } = context;
    const email = (claims as { email?: string }).email ?? null;

    // Profile
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (!existingProfile) {
      const fallbackName = email ? email.split("@")[0] : "Cosmic Builder";
      await supabase.from("profiles").insert({
        id: userId,
        display_name: fallbackName,
        plan: "free",
      });
    }

    // Credits
    const { data: existingCredits } = await supabase
      .from("credits")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (!existingCredits) {
      await supabase.from("credits").insert({
        user_id: userId,
        balance: STARTUP_CREDITS,
        last_daily_claim: today(),
      });
      await supabase.from("credit_ledger").insert({
        user_id: userId,
        delta: STARTUP_CREDITS,
        reason: "Welcome bonus",
      });
    } else if (existingCredits.last_daily_claim !== today()) {
      const newBalance = existingCredits.balance + DAILY_CREDITS;
      await supabase
        .from("credits")
        .update({ balance: newBalance, last_daily_claim: today() })
        .eq("user_id", userId);
      await supabase.from("credit_ledger").insert({
        user_id: userId,
        delta: DAILY_CREDITS,
        reason: "Daily credits",
      });
    }

    const [{ data: profile }, { data: credits }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("credits").select("*").eq("user_id", userId).single(),
    ]);

    return { profile, credits };
  });

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile }, { data: credits }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("credits").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    return { profile, credits, userId };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { display_name?: string; avatar_url?: string }) =>
    z
      .object({ display_name: z.string().max(80).optional(), avatar_url: z.string().max(500).optional() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: profile, error } = await supabase
      .from("profiles")
      .update(data)
      .eq("id", userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return profile;
  });

export const setPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { plan: "free" | "pro" }) =>
    z.object({ plan: z.enum(["free", "pro"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: profile, error } = await supabase
      .from("profiles")
      .update({ plan: data.plan })
      .eq("id", userId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return profile;
  });

export const getLedger = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("credit_ledger")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);
    return data ?? [];
  });
