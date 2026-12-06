import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { telegramLinks } from "@/lib/telegram-links.server";

export type TelegramLink = {
  linked: boolean;
  code: string | null;
  telegram_name: string | null;
  telegram_username: string | null;
};

function newCode(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  // Cryptographic randomness with rejection sampling, so codes cannot be predicted.
  const limit = 256 - (256 % chars.length);
  while (out.length < 6) {
    const buf = crypto.getRandomValues(new Uint8Array(16));
    for (const b of buf) {
      if (out.length >= 6) break;
      if (b < limit) out += chars[b % chars.length];
    }
  }
  return out;
}

/**
 * Get (or create) the user's Telegram link row. Every user gets their own
 * unique code. The bot username is read from the TELEGRAM_BOT_USERNAME
 * environment variable (set in Lovable secrets).
 */
export const getTelegramLink = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TelegramLink & { botUsername: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as any).userId as string;

    let { data: row } = await telegramLinks(supabaseAdmin)
      .select("code, telegram_chat_id, telegram_name, telegram_username")
      .eq("user_id", userId)
      .maybeSingle();

    if (!row) {
      const code = newCode();
      const { data: inserted, error } = await telegramLinks(supabaseAdmin)
        .insert({ user_id: userId, code })
        .select("code, telegram_chat_id, telegram_name, telegram_username")
        .single();
      if (error) throw new Error(error.message);
      row = inserted;
    }

    if (!row) throw new Error("Telegram link could not be loaded");

    return {
      linked: !!row.telegram_chat_id,
      code: row.code,
      telegram_name: row.telegram_name,
      telegram_username: row.telegram_username,
      botUsername: process.env.TELEGRAM_BOT_USERNAME ?? null,
    };
  });

export const regenerateTelegramCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ code: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as any).userId as string;
    // New code unlinks the old Telegram chat (user must re-link).
    const code = newCode();
    const { error } = await telegramLinks(supabaseAdmin)
      .upsert(
        { user_id: userId, code, telegram_chat_id: null, telegram_name: null, telegram_username: null, linked_at: null },
        { onConflict: "user_id" },
      );
    if (error) throw new Error(error.message);
    return { code };
  });

export const disconnectTelegram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as any).userId as string;
    const { error } = await telegramLinks(supabaseAdmin).delete().eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
