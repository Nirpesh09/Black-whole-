import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { GlassAuth } from "@/components/auth/GlassAuth";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Black Whole" },
      {
        name: "description",
        content:
          "Sign in or create a free Black Whole account to describe an idea and watch it become a real, published website in seconds.",
      },
      { property: "og:title", content: "Sign in — Black Whole" },
      {
        property: "og:description",
        content: "Describe an idea. Watch it become a real, published website.",
      },
    ],
    links: [{ rel: "canonical", href: "https://blackwhole.online/auth" }],
  }),
  component: AuthPage,
});

/** Sanitize redirect to a same-origin path only. */
function safeRedirect(raw?: string): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function AuthPage() {
  const navigate = useNavigate();
  const { redirect: redirectParam } = Route.useSearch();
  const target = safeRedirect(redirectParam);

  // Someone who already has a session should never sit on the sign-in screen.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session?.user) return;
      const stored = sessionStorage.getItem("warp_auth_redirect");
      sessionStorage.removeItem("warp_auth_redirect");
      navigate({ to: safeRedirect(stored ?? target), replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate, target]);

  return <GlassAuth redirectTo={target} />;
}

export { redirect };
