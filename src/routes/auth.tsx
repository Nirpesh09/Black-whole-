import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AuthForm } from "@/components/auth/AuthForm";
import { WarpLogo } from "@/components/WarpLogo";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Warp" },
      {
        name: "description",
        content:
          "Sign in or create a free Warp account to describe an idea and watch it become a real, published website in seconds.",
      },
      { property: "og:title", content: "Sign in — Warp" },
      {
        property: "og:description",
        content: "Describe an idea. Watch it become a real, published website.",
      },
    ],
    links: [{ rel: "canonical", href: "https://cosmicagent.lovable.app/auth" }],
  }),
  component: AuthPage,
});

/** Sanitize redirect to a same-origin path only. */
function safeRedirect(raw?: string): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function MobileStrip() {
  const dots = useMemo(
    () =>
      Array.from({ length: 24 }).map((_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 1 + Math.random() * 2,
        duration: 7 + Math.random() * 8,
        delay: -Math.random() * 12,
      })),
    [],
  );
  return (
    <div
      className="relative flex h-[120px] items-center justify-center overflow-hidden lg:hidden"
      style={{ background: "linear-gradient(160deg, #07070f 0%, #1a1a2e 100%)" }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {dots.map((p) => (
          <span
            key={p.id}
            className="animate-float-up absolute bottom-0 rounded-full bg-[#a5b4fc]"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size,
              boxShadow: "0 0 6px #818cf8",
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="relative z-10" style={{ filter: "drop-shadow(0 0 14px rgba(99,102,241,0.5))" }}>
        <WarpLogo size={56} />
      </div>
    </div>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const { redirect: redirectParam } = Route.useSearch();
  const target = safeRedirect(redirectParam);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: target });
    });
  }, [navigate, target]);

  return (
    <div
      className="min-h-screen lg:grid lg:grid-cols-[55%_45%]"
      style={{ background: "linear-gradient(160deg, #07070f 0%, #1a1a2e 100%)" }}
    >
      <AuthShowcase />
      <MobileStrip />
      <main id="main-content" className="flex min-h-[calc(100vh-120px)] items-center lg:min-h-screen">
        <AuthForm redirectTo={target} />
      </main>
    </div>
  );
}

export { redirect };
