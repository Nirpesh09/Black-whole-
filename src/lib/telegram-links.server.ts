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