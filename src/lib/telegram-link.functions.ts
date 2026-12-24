import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { telegramLinks, newLinkCode, validLinkCode } from "@/lib/telegram-links.server";

export type TelegramLink = {
  linked: boolean;
  code: string | null;
  telegram_name: string | null;
  telegram_username: string | null;
};

/**
 * Get (or create) the user's Telegram link row. Every user gets their own
 * unique code. The bot username is read from the TELEGRAM_BOT_USERNAME
 * environment variable (set in Lovable secrets).
 */
export const getTelegramLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TelegramLink & { botUsername: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = (context as any).userId as string;

    let { data: row } = await telegramLinks(supabaseAdmin)
      .select("code, telegram_chat_id, telegram_name, telegram_username")
      .eq("user_id", userId)
      .maybeSingle();

    if (!row) {
      const code = newLinkCode();
      const { data: inserted, error } = await telegramLinks(supabaseAdmin)
        .insert({ user_id: userId, code })
        .select("code, telegram_chat_id, telegram_name, telegram_username")
        .single();
      if (error) throw new Error(error.message);
      row = inserted;
    }

    if (row && !row.telegram_chat_id && !validLinkCode(row.code)) {
      const {error} = await telegramLinks(supabaseAdmin).update({code: newLinkCode()})
        .eq("user_id",userId).eq("code",row.code).is("telegram_chat_id", null);
      if (error) throw new Error("Could not refresh Telegram invitation.");
      row = (await telegramLinks(supabaseAdmin).select("code, telegram_chat_id, telegram_name, telegram_username")
        .eq("user_id",userId).maybeSingle()).data;
    }
    if (!row) throw new Error("Telegram link could not be loaded");

    return {
      linked: !!row.telegram_chat_id,
      code: row.telegram_chat_id ? null : row.code,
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
    const code = newLinkCode();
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
