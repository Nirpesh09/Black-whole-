import { describe, expect, it } from "vitest";
import { saveVerificationCode, tooManyRecentCodes, type CodeStoreDb } from "../email-verification-store.server";

const sha256 = (v: string) => `h(${v})`;
const input = { userId: "u1", email: "a@b.co", code: "123456", salt: "s", expiresAt: "x", sha256 };

function fakeDb(hasSaltColumn: boolean, otherError?: string) {
  const rows: Record<string, unknown>[] = [];
  const db: CodeStoreDb = {
    from: () => ({
      insert: async (row: never) => {
        const r = row as Record<string, unknown>;
        if (otherError) return { error: { message: otherError } };
        if (!hasSaltColumn && "code_salt" in r) {
          return {
            error: {
              code: "PGRST204",
              message: "Could not find the 'code_salt' column of 'email_verifications' in the schema cache",
            },
          };
        }
        rows.push(r);
        return { error: null };
      },
    }),
  };
  return { db, rows };
}

describe("saving an email verification code", () => {
  it("stores a salted hash when the database has the salt column", async () => {
    const { db, rows } = fakeDb(true);
    expect(await saveVerificationCode(db, input)).toEqual({ salted: true });
    expect(rows).toEqual([
      { user_id: "u1", email: "a@b.co", expires_at: "x", code_hash: "h(s:123456)", code_salt: "s" },
    ]);
  });

  it("still saves the code, unsalted, when the salt column is missing", async () => {
    const { db, rows } = fakeDb(false);
    expect(await saveVerificationCode(db, input)).toEqual({ salted: false });
    expect(rows).toEqual([{ user_id: "u1", email: "a@b.co", expires_at: "x", code_hash: "h(123456)" }]);
  });

  it("fails on any other database error instead of retrying", async () => {
    const { db, rows } = fakeDb(true, "permission denied for table email_verifications");
    await expect(saveVerificationCode(db, input)).rejects.toThrow("permission denied");
    expect(rows).toEqual([]);
  });
});

describe("resend cap without the shared counter", () => {
  it("allows the sign-up code plus three resends an hour, then stops", () => {
    expect(tooManyRecentCodes(null)).toBe(false);
    expect(tooManyRecentCodes(3)).toBe(false);
    expect(tooManyRecentCodes(4)).toBe(true);
  });
});
