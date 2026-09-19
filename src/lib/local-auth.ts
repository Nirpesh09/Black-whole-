/**
 * Local (localStorage-based) auth system — no Supabase required.
 * Stores users and sessions client-side so login/signup work without
 * any external service.
 */

export interface LocalUser {
  id: string;
  email: string;
  user_metadata: { display_name?: string; full_name?: string };
  aud: "authenticated";
  created_at: string;
}

interface StoredUser {
  user: LocalUser;
  passwordHash: string;
}

interface LocalSession {
  user: LocalUser;
  token: string;
}

const USERS_KEY = "warp_local_users";
const SESSION_KEY = "warp_local_session";

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function getUsers(): Record<string, StoredUser> {
  try {
    return JSON.parse(getStorage()?.getItem(USERS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function saveUsers(users: Record<string, StoredUser>) {
  getStorage()?.setItem(USERS_KEY, JSON.stringify(users));
}

export function signUp(
  email: string,
  password: string,
  name?: string,
): { ok: true; user: LocalUser } | { ok: false; error: string } {
  const key = email.toLowerCase().trim();
  const users = getUsers();
  if (users[key]) return { ok: false, error: "An account with this email already exists." };

  const displayName = name?.trim() || key.split("@")[0];
  const user: LocalUser = {
    id: crypto.randomUUID(),
    email: key,
    user_metadata: { display_name: displayName, full_name: name?.trim() || undefined },
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };

  users[key] = { user, passwordHash: hashPassword(password) };
  saveUsers(users);

  const session: LocalSession = { user, token: crypto.randomUUID() };
  getStorage()?.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, user };
}

export function signIn(
  email: string,
  password: string,
): { ok: true; user: LocalUser } | { ok: false; error: string } {
  const key = email.toLowerCase().trim();
  const users = getUsers();
  const record = users[key];
  if (!record || record.passwordHash !== hashPassword(password)) {
    return { ok: false, error: "Invalid email or password." };
  }
  const session: LocalSession = { user: record.user, token: crypto.randomUUID() };
  getStorage()?.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, user: record.user };
}

export function getSession(): LocalSession | null {
  try {
    return JSON.parse(getStorage()?.getItem(SESSION_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function getCurrentUser(): LocalUser | null {
  return getSession()?.user ?? null;
}

export function signOut() {
  getStorage()?.removeItem(SESSION_KEY);
}
