import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * CLI connections — a demo lane for the owner.
 *
 * The two CLIs the owner uses (Codex, Antigravity) authenticate with a token
 * their local install already holds. This lets the owner paste that token once
 * and have the workspace run on their own subscription instead of the house
 * keys: the token is encrypted at rest, never returned to the browser, and can
 * be disconnected at any time.
 *
 * Scope: owner only. Nothing here is reachable for a normal account.
 */

const CODEX_BASE = "https://chatgpt.com/backend-api/codex";
const CODEX_TOKEN_URL = "https://auth.openai.com/oauth/token";
// Codex CLI's public OAuth client (the same one its own login flow uses).
const CODEX_CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";

export type CliKind = "codex" | "antigravity" | "cortex";

export type CliConnection = {
  id: string;
  cli: CliKind;
  label: string;
  models: string[];
  verifiedAt: string | null;
  lastError: string | null;
  account: string | null;
};

const PROVIDER_FOR: Record<CliKind, string> = {
  codex: "cli_codex",
  antigravity: "cli_antigravity",
  cortex: "cli_cortex",
};

async function requireOwner(supabase: unknown, userId: string) {
  const { data } = await (supabase as { rpc: (n: string, a: unknown) => Promise<{ data: unknown }> }).rpc(
    "is_owner",
    { _user_id: userId },
  );
  if (!data) throw new Error("Owner only");
}

/** Pull the tokens out of whatever the CLI wrote to disk. */
function parseCodexBlob(blob: string): {
  accessToken: string;
  refreshToken: string | null;
  accountId: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(blob);
  } catch {
    throw new Error("Paste the whole ~/.codex/auth.json file contents.");
  }
  const root = parsed as { tokens?: Record<string, unknown>; OPENAI_API_KEY?: unknown };
  const tokens = (root.tokens ?? {}) as Record<string, unknown>;
  const accessToken =
    (typeof tokens.access_token === "string" && tokens.access_token) ||
    (typeof root.OPENAI_API_KEY === "string" && root.OPENAI_API_KEY) ||
    "";
  if (!accessToken) {
    throw new Error("That file has no access_token. Run `codex login` again, then copy ~/.codex/auth.json.");
  }
  return {
    accessToken,
    refreshToken: typeof tokens.refresh_token === "string" ? tokens.refresh_token : null,
    accountId: typeof tokens.account_id === "string" ? tokens.account_id : null,
  };
}

/** Exchange a stale access token for a fresh one (Codex rotates them hourly). */
async function refreshCodex(refreshToken: string) {
  const res = await fetch(CODEX_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: CODEX_CLIENT_ID,
      scope: "openid profile email",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof json.error_description === "string"
        ? json.error_description
        : "Codex rejected that token. Run `codex login` and paste the fresh auth.json.",
    );
  }
  return {
    accessToken: String(json.access_token ?? ""),
    refreshToken: typeof json.refresh_token === "string" ? json.refresh_token : null,
  };
}

async function codexIdentity(accessToken: string, accountId: string | null) {
  const res = await fetch("https://chatgpt.com/backend-api/me", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(accountId ? { "chatgpt-account-id": accountId } : {}),
      "User-Agent": "codex-cli/0.60",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const email =
    (typeof json.email === "string" && json.email) ||
    (typeof (json.user as { email?: string })?.email === "string"
      ? (json.user as { email: string }).email
      : null);
  return { email, plan: typeof json.plan_type === "string" ? json.plan_type : null };
}

/** The models a Codex subscription can serve. */
const CODEX_MODELS = ["gpt-5.1-codex", "gpt-5-codex", "gpt-5.1-codex-mini", "gpt-5-codex-mini"];

/** The models an Antigravity plan can serve. */
const AGY_MODELS = ["gemini-3-pro", "gemini-3-flash", "gemini-2.5-pro", "gemini-2.5-flash"];

export const listCliConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CliConnection[]> => {
    await requireOwner(context.supabase, context.userId);
    const { data } = await context.supabase
      .from("user_provider_connections")
      .select("id, provider, label, available_models, verified_at, last_error, key_hint")
      .eq("user_id", context.userId)
      .in("provider", [PROVIDER_FOR.codex, PROVIDER_FOR.antigravity]);
    return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      cli: (row.provider === PROVIDER_FOR.codex ? "codex" : "antigravity") as CliKind,
      label: String(row.label ?? row.provider),
      models: (row.available_models as string[] | null) ?? [],
      verifiedAt: (row.verified_at as string | null) ?? null,
      lastError: (row.last_error as string | null) ?? null,
      account: (row.key_hint as string | null) ?? null,
    }));
  });

export const connectCli = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cli: CliKind; token: string }) =>
    z
      .object({
        cli: z.enum(["codex", "antigravity", "cortex"]),
        token: z.string().min(10).max(8000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireOwner(context.supabase, context.userId);
    const { encryptSecret, keyHint } = await import("./provider-crypto.server");

    let secretJson: string;
    let models: string[];
    let account: string | null = null;
    let baseUrl: string;

    if (data.cli === "codex") {
      const parsed = parseCodexBlob(data.token);
      let accessToken = parsed.accessToken;
      let refreshToken = parsed.refreshToken;
      const accountId = parsed.accountId;

      let identity = await codexIdentity(accessToken, accountId);
      if (!identity && refreshToken) {
        const fresh = await refreshCodex(refreshToken);
        accessToken = fresh.accessToken;
        refreshToken = fresh.refreshToken ?? refreshToken;
        identity = await codexIdentity(accessToken, accountId);
      }
      if (!identity) {
        throw new Error(
          "Codex rejected that token. Run `codex login` on your machine, then paste the new ~/.codex/auth.json.",
        );
      }
      account = identity.email ?? identity.plan ?? "codex";
      models = CODEX_MODELS;
      baseUrl = CODEX_BASE;
      secretJson = JSON.stringify({ accessToken, refreshToken, accountId });
    } else {
      // Antigravity writes its session token as JSON too; keep whatever shape
      // it has and pull the bearer out of the common keys.
      let bearer = "";
      try {
        const parsed = JSON.parse(data.token) as Record<string, unknown>;
        const nested = (parsed.tokens ?? parsed.token ?? parsed) as Record<string, unknown>;
        bearer =
          (typeof nested.access_token === "string" && nested.access_token) ||
          (typeof nested.accessToken === "string" && nested.accessToken) ||
          (typeof parsed.token === "string" && parsed.token) ||
          "";
      } catch {
        bearer = data.token.trim();
      }
      if (!bearer) {
        throw new Error("Paste the Antigravity token (or its JSON file contents).");
      }
      models = AGY_MODELS;
      baseUrl = "https://cloudcode-pa.googleapis.com/v1internal";
      secretJson = JSON.stringify({ accessToken: bearer });
      account = "antigravity";
    }

    const row = {
      user_id: context.userId,
      provider: PROVIDER_FOR[data.cli],
      label: data.cli === "codex" ? "Codex CLI" : "Antigravity CLI",
      base_url: baseUrl,
      api_format: data.cli === "codex" ? "codex" : "google",
      encrypted_key: encryptSecret(secretJson),
      key_hint: account,
      verified_at: new Date().toISOString(),
      last_error: null,
      available_models: models,
      updated_at: new Date().toISOString(),
    };

    const { data: existing } = await context.supabase
      .from("user_provider_connections")
      .select("id")
      .eq("user_id", context.userId)
      .eq("provider", PROVIDER_FOR[data.cli])
      .maybeSingle();

    if (existing?.id) {
      const { error } = await context.supabase
        .from("user_provider_connections")
        .update(row)
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { ok: true as const, id: String(existing.id), models, account };
    }

    const { data: inserted, error } = await context.supabase
      .from("user_provider_connections")
      .insert(row)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true as const, id: String(inserted.id), models, account };
  });

export const disconnectCli = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cli: CliKind }) =>
    z.object({ cli: z.enum(["codex", "antigravity"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireOwner(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("user_provider_connections")
      .delete()
      .eq("user_id", context.userId)
      .eq("provider", PROVIDER_FOR[data.cli]);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/**
 * Shared save path used by both the manual paste flow and the one-click
 * pairing endpoint, so a paired CLI lands in exactly the same shape.
 */
export async function saveCliConnectionForUser(
  supabase: any,
  userId: string,
  cli: CliKind,
  rawToken: string,
) {
  const { encryptSecret } = await import("./provider-crypto.server");
  const token = String(rawToken || "").trim();
  if (token.length < 10) throw new Error("That CLI credential looks empty. Run the connect command again.");

  let secretJson: string;
  let models: string[];
  let account: string | null = null;
  let baseUrl: string;
  let apiFormat: string;

  if (cli === "codex") {
    const parsed = parseCodexBlob(token);
    let accessToken = parsed.accessToken;
    let refreshToken = parsed.refreshToken;
    const accountId = parsed.accountId;
    let identity = await codexIdentity(accessToken, accountId);
    if (!identity && refreshToken) {
      const fresh = await refreshCodex(refreshToken);
      accessToken = fresh.accessToken;
      refreshToken = fresh.refreshToken ?? refreshToken;
      identity = await codexIdentity(accessToken, accountId);
    }
    if (!identity) throw new Error("Codex rejected that session. Run `codex login` again, then reconnect.");
    account = identity.email ?? identity.plan ?? "codex";
    models = CODEX_MODELS;
    baseUrl = CODEX_BASE;
    apiFormat = "codex";
    secretJson = JSON.stringify({ accessToken, refreshToken, accountId });
  } else {
    let bearer = "";
    try {
      const parsed = JSON.parse(token) as Record<string, unknown>;
      const nested = (parsed.tokens ?? parsed.token ?? parsed) as Record<string, unknown>;
      bearer =
        (typeof nested.access_token === "string" && nested.access_token) ||
        (typeof nested.accessToken === "string" && nested.accessToken) ||
        (typeof parsed.token === "string" && parsed.token) ||
        "";
    } catch {
      bearer = token;
    }
    if (!bearer) throw new Error("No session found in that file. Sign in with the CLI first, then reconnect.");
    if (cli === "antigravity") {
      models = AGY_MODELS;
      baseUrl = "https://cloudcode-pa.googleapis.com/v1internal";
      apiFormat = "google";
      account = "antigravity";
    } else {
      models = ["cortex-code"];
      baseUrl = process.env.BW_CORTEX_BASE_URL ?? "https://cortex.snowflake.com/api/v1";
      apiFormat = "openai";
      account = "cortex";
    }
    secretJson = JSON.stringify({ accessToken: bearer });
  }

  const row = {
    user_id: userId,
    provider: PROVIDER_FOR[cli],
    label: cli === "codex" ? "Codex CLI" : cli === "antigravity" ? "Antigravity CLI" : "Cortex CLI",
    base_url: baseUrl,
    api_format: apiFormat,
    encrypted_key: encryptSecret(secretJson),
    key_hint: account,
    verified_at: new Date().toISOString(),
    last_error: null,
    available_models: models,
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabase
    .from("user_provider_connections")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", PROVIDER_FOR[cli])
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase.from("user_provider_connections").update(row).eq("id", existing.id);
    if (error) throw new Error(error.message);
    return { ok: true as const, id: String(existing.id), models, account, cli };
  }
  const { data: inserted, error } = await supabase
    .from("user_provider_connections")
    .insert(row)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { ok: true as const, id: String(inserted.id), models, account, cli };
}

/** Mint the one-click pairing code shown in the connect panel. */
export const createCliPairCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOwner(context.supabase, context.userId);
    const { createPairCode } = await import("./cli-pair.server");
    return createPairCode(context.userId);
  });
