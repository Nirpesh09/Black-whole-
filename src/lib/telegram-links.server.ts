import type { SupabaseClient } from "@supabase/supabase-js";

/** Legacy external-backend contract. This is not part of the managed schema;
 * keep its queries isolated without altering generated clients or their auth.
 */
type TelegramLinkRow = {
  user_id: string;
  code: string;
  telegram_chat_id: number | null;
  telegram_username: string | null;
  telegram_name: string | null;
  linked_at: string | null;
};

type TelegramDatabase = {
  public: {
    Tables: {
      telegram_links: {
        Row: TelegramLinkRow;
        Insert: Pick<TelegramLinkRow, "user_id" | "code"> & Partial<TelegramLinkRow>;
        Update: Partial<TelegramLinkRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};

export function telegramLinks(client: unknown) {
  return (client as SupabaseClient<TelegramDatabase>).from("telegram_links");
}

// A private-chat invitation contains 128 random bits and expires in ten minutes.
// Time lives in the token so existing external installations need no new columns.
export function newLinkCode(now = Date.now()) {
  const issued = Math.floor(now / 1000).toString(16).padStart(8, "0");
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2,"0")).join("");
  return (issued + secret).toUpperCase();
}

export function validLinkCode(code: string, now = Date.now()) {
  if (!/^[0-9A-F]{40}$/.test(code)) return false;
  const age = now - Number.parseInt(code.slice(0,8),16) * 1000;
  return age >= 0 && age < 600000;
}

export async function claimTelegramLink(
  client: unknown, request: Request, code: string, chatId: number, username: string, name: string,
) {
  if (!Number.isSafeInteger(chatId) || chatId <= 0 || !validLinkCode(code)) return false;
  const { checkRateLimitShared } = await import("./rate-limit-shared.server");
  const verdict = await checkRateLimitShared(request, { scope: "telegram-link-" + chatId, limit: 5, windowMs: 600000 });
  if (!verdict.ok || !verdict.shared) return false;
  // Claim and rotate in one statement. The database also enforces unique chats.
  const {data, error} = await telegramLinks(client).update({
    code: newLinkCode(), telegram_chat_id: chatId, telegram_name: name.slice(0,120) || null,
    telegram_username: username.slice(0,64) || null, linked_at: new Date().toISOString(),
  }).eq("code", code).is("telegram_chat_id", null).select("user_id").maybeSingle();
  return !error && !!data;
}
