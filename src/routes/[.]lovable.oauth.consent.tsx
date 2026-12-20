import { pendingTotp } from "@/lib/auth-session";
import { getBrowserSession } from "@/lib/browser-session";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { WarpLogo } from "@/components/WarpLogo";

// Minimal typed wrapper over the beta `supabase.auth.oauth` namespace.
type OAuthDetails = {
  client?: { name?: string; client_id?: string } | null;
  redirect_url?: string;
  redirect_to?: string;
  scope?: string;
  scopes?: string[];
};
type OAuthResult = { data: OAuthDetails | null; error: { message: string } | null };
type OAuthApi = {
  getAuthorizationDetails: (id: string) => Promise<OAuthResult>;
  approveAuthorization: (id: string) => Promise<OAuthResult>;
  denyAuthorization: (id: string) => Promise<OAuthResult>;
};
export function oauthApi(): OAuthApi {
  return (supabase.auth as unknown as { oauth: OAuthApi }).oauth;
}

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // Browser-only: the Supabase client reads its session from localStorage,
  // absent on the SSR pass.
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s.authorization_id === "string" ? s.authorization_id : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) return;
    const session = await getBrowserSession();
    if (!session || pendingTotp(session)) {
      const next = location.pathname + location.searchStr;
      throw redirect({ to: "/auth", search: { redirect: next } });
    }
  },
  loaderDeps: ({ search }) => ({ authorizationId: search.authorization_id }),
  loader: async ({ deps: { authorizationId } }) => {
    if (!authorizationId) return null;
    const { data, error } = await oauthApi().getAuthorizationDetails(authorizationId);
    if (error) throw new Error(error.message);
    const immediate = data?.redirect_url ?? data?.redirect_to;
    if (immediate && !data?.client) throw redirect({ href: immediate });
    return data;
  },
  component: Consent,
  errorComponent: ({ error }) => (
    <ConsentShell>
      <p className="text-sm text-[#f87171]">
        Could not load this authorization request: {String((error as Error)?.message ?? error)}
      </p>
    </ConsentShell>
  ),
});

function ConsentShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex min-h-screen items-center justify-center px-6"
      style={{ background: "linear-gradient(160deg, #07070f 0%, #1a1a2e 100%)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-8"
        style={{
          background: "rgba(255,255,255,0.03)",
          backdropFilter: "blur(20px)",
          borderColor: "rgba(255,255,255,0.08)",
        }}
      >
        <div className="mb-6 flex justify-center">
          <WarpLogo size={48} />
        </div>
        {children}
      </div>
    </div>
  );
}

function Consent() {
  const details = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authorization_id || !details) {
    return (
      <ConsentShell>
        <p className="text-sm text-white">This connection link is incomplete. Return to the app that sent you here and start the connection again.</p>
      </ConsentShell>
    );
  }
  const clientName = details.client?.name ?? "An app";
  const scopes = details?.scopes ?? (details?.scope ? details.scope.split(/\s+/).filter(Boolean) : []);

  async function decide(approve: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const api = oauthApi();
      const { data, error } = approve
        ? await api.approveAuthorization(authorization_id)
        : await api.denyAuthorization(authorization_id);
      if (error) throw new Error(error.message);
      const target = data?.redirect_url ?? data?.redirect_to;
      if (!target) throw new Error("No redirect returned by the authorization server.");
      window.location.href = target;
    } catch {
      setBusy(false);
      setError("Couldn’t finish connecting. Please try again.");
    }
  }

  return (
    <ConsentShell>
      <h1 className="text-center text-xl font-bold text-[#e2e8f0]">
        Connect {clientName} to Black Whole
      </h1>
      <p className="mt-2 text-center text-sm text-[#94a3b8]">
        This lets <span className="font-medium text-[#e2e8f0]">{clientName}</span> use Black Whole as you —
        managing your projects and reading your Superagent threads.
      </p>

      {scopes.length > 0 && (
        <ul className="mt-4 space-y-1 rounded-xl border p-3 text-xs text-[#94a3b8]" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          {scopes.map((s: string) => (
            <li key={s}>• {s}</li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-center text-xs text-[#64748b]">
        This does not bypass Black Whole's permissions — access stays limited to your own data.
      </p>

      {error && (
        <p role="alert" className="mt-4 text-center text-sm text-[#f87171]">
          {error}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(false)}
          className="rounded-xl border px-4 py-3 text-sm font-medium text-[#e2e8f0] transition-colors hover:bg-white/5 disabled:opacity-60"
          style={{ borderColor: "rgba(255,255,255,0.1)" }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide(true)}
          className="rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-70"
          style={{ background: "linear-gradient(135deg,#6366f1,#7c3aed)" }}
        >
          {busy ? "Connecting…" : "Approve"}
        </button>
      </div>
    </ConsentShell>
  );
}
