// Saves a freshly issued email verification code.
//
// New codes are stored as SHA-256(salt + ":" + code) with a per-code salt in
// the code_salt column. A database that has not received that column yet
// (migration 20261115000002) rejects the row, which used to stop every
// sign-up from getting a code. In that case the row is saved the legacy way
// (unsalted hash, no salt), which the verify step already accepts.

type InsertResult = { error: { message: string; code?: string } | null };
type CodeTable = { insert: (row: never) => PromiseLike<InsertResult> };
export type CodeStoreDb = { from: (table: "email_verifications") => CodeTable };

export function isMissingSaltColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  if (!/code_salt/.test(error.message ?? "")) return false;
  return error.code === "PGRST204" || error.code === "42703" || /column/i.test(error.message ?? "");
}

export async function saveVerificationCode(
  db: CodeStoreDb,
  input: {
    userId: string;
    email: string;
    code: string;
    salt: string;
    expiresAt: string;
    sha256: (value: string) => string;
  },
): Promise<{ salted: boolean }> {
  const base = { user_id: input.userId, email: input.email, expires_at: input.expiresAt };
  const first = await db.from("email_verifications").insert({
    ...base,
    code_hash: input.sha256(`${input.salt}:${input.code}`),
    code_salt: input.salt,
  } as never);
  if (!first.error) return { salted: true };
  if (!isMissingSaltColumn(first.error)) throw new Error(first.error.message);

  console.warn(
    "email_verifications.code_salt is missing; saving the code without a salt. Run supabase/manual/20261218_email_code_salt.sql.",
  );
  const second = await db.from("email_verifications").insert({
    ...base,
    code_hash: input.sha256(input.code),
  } as never);
  if (second.error) throw new Error(second.error.message);
  return { salted: false };
}

/** Per-address resend cap used when the shared counter is unavailable:
 *  the sign-up code plus three resends an hour, then no more emails. */
export const MAX_CODES_PER_HOUR = 4;
export function tooManyRecentCodes(issuedInLastHour: number | null | undefined): boolean {
  return (issuedInLastHour ?? 0) >= MAX_CODES_PER_HOUR;
}
