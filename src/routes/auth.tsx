import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShowcase } from "@/components/auth/AuthShowcase";
import { AuthForm } from "@/components/auth/AuthForm";
import { RetroGrid } from "@/components/auth/RetroGrid";
import { WarpLogo } from "@/components/WarpLogo";
import { FadeIn } from "@/components/animations";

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

/**
 * Compact header for the stacked (< lg) layout, where the cinematic showcase
 * is hidden. Fixed values — no Math.random() — so server and client agree.
 */
function MobileStrip() {
  const [dots] = useState(() =>
    Array.from({ length: 22 }).map((_, i) => ({
      id: i,
      left: (i * 23 + 7) % 96,
      size: 1 + (i % 3) * 0.6,
      duration: 8 + (i % 5) * 1.8,
      delay: -((i * 11) % 14),
    })),
  );

  return (
    <div
      className="relative flex h-[120px] shrink-0 items-center justify-center overflow-hidden lg:hidden"
      style={{ background: "#05070a" }}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {dots.map((d) => (
          <span
            key={d.id}
            className="animate-float-up absolute bottom-0 rounded-full"
            style={{
              left: `${d.left}%`,
              width: d.size,
              height: d.size,
              background: "#38d9f5",
              boxShadow: "0 0 7px #38d9f5",
              animationDuration: `${d.duration}s`,
              animationDelay: `${d.delay}s`,
            }}
          />
        ))}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 70% at 50% 60%, rgba(56,217,245,0.16), transparent 70%)",
          }}
        />
      </div>
      <div
        className="relative z-10"
        style={{ filter: "drop-shadow(0 0 16px rgba(56,217,245,0.5))" }}
      >
        <WarpLogo size={54} />
      </div>
    </div>
  );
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

  return (
    <div className="auth-root auth-shell relative min-h-screen overflow-hidden lg:grid lg:grid-cols-[54%_46%]">
      {/* Emergent-style scrolling perspective floor — spans the full page
          width behind both columns, exactly like the emergent.sh login. */}
      <RetroGrid
        height="50%"
        top="50%"
        gridSizeX={70}
        gridSizeY={30}
        gridLineWidth={1.2}
        gridOpacity={0.75}
        fadeIntensity={55}
        lineRgb="168, 182, 193"
        backgroundColor="transparent"
        fadeRgb="4, 6, 10"
      />
      <AuthShowcase />
      <MobileStrip />

      <main
        id="main-content"
        className="relative flex min-h-[calc(100vh-120px)] items-center justify-center px-5 py-12 sm:px-8 lg:min-h-screen"
      >
        <FadeIn y={22} className="relative z-10 w-full max-w-[430px]">
          <div className="pointer-events-none absolute -inset-10 -z-10 rounded-full opacity-70" style={{ background: "radial-gradient(closest-side, rgba(56,217,245,0.14), transparent)" }} aria-hidden />
          <AuthForm redirectTo={target} />
        </FadeIn>
      </main>
    </div>
  );
}

export { redirect };
