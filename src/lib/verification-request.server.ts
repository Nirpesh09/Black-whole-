import { useSession as openServerSession } from "@tanstack/react-start/server";
import { configuredServiceRoleKey } from "./supabase-endpoint.server";

// This grant only permits another delivery to the same pending signup.
// It cannot authenticate the recipient or prove mailbox ownership.
type VerificationRequest = { email?: string; userId?: string; issued?: number };

async function pending() {
  const password = process.env.ADMIN_SESSION_SECRET || configuredServiceRoleKey();
  if (!password) throw new Error("Verification unavailable");
  return openServerSession<VerificationRequest>({
    name: "bw-verify-request",
    password,
    maxAge: 1800,
    sessionHeader: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    },
  });
}

export async function rememberVerification(email: string, userId: string) {
  const session = await pending();
  await session.update({ email: email.trim().toLowerCase(), userId, issued: Date.now() });
}

export async function pendingVerification(email: string) {
  const { data } = await pending();
  const age = Date.now() - (data.issued ?? 0);
  return data.email === email && age >= 0 && age < 1800000 ? data.userId : null;
}
