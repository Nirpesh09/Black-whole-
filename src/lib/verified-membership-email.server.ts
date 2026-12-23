import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Read mailbox verification from Auth rather than trusting a session email claim. */
export async function verifiedMembershipEmail(
  userId: string,
): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (error || !user?.email || !user.email_confirmed_at) return null;
  const confirmedByProvider = user.identities?.some(
    (identity) =>
      (identity.provider === "google" || identity.provider === "github") &&
      identity.identity_data?.email_verified === true &&
      String(identity.identity_data?.email ?? "").toLowerCase() ===
        user.email!.toLowerCase(),
  );
  const email = user.email.trim().toLowerCase();
  const confirmedByCode =
    user.app_metadata?.bw_email_verified === true &&
    user.app_metadata?.bw_email_verified_address === email;
  return confirmedByProvider || confirmedByCode ? email : null;
}
