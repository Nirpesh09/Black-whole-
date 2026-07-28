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

/** Animated floating orbs for the white right panel. */
function WhiteOrbs() {
  const orbs = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => ({
        id: i,
        size: 180 + i * 60,
        x: [10, 70, 30, 80, 15, 55][i],
        y: [15, 60, 80, 20, 55, 40][i],
        duration: 14 + i * 3,
        delay: -i * 2.5,
        color: i % 2 === 0 ? "rgba(242,83,42,0.06)" : "rgba(253,186,116,0.07)",
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {orbs.map((o) => (
        <div
          key={o.id}
          className="absolute rounded-full"
          style={{
            width: o.size,
            height: o.size,
            left: `${o.x}%`,
            top: `${o.y}%`,
            transform: "translate(-50%,-50%)",
            background: o.color,
            filter: "blur(40px)",
            animation: `authFloat ${o.duration}s ease-in-out ${o.delay}s infinite alternate`,
          }}
        />
      ))}
    </div>
  );
}

/** Tiny mobile header strip shown below 1024 px. */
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
      className="relative flex h-[110px] items-center justify-center overflow-hidden lg:hidden"
      style={{ background: "#0a0a0a" }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {dots.map((p) => (
          <span
            key={p.id}
            className="animate-float-up absolute bottom-0 rounded-full bg-[#F2532A]"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size,
              boxShadow: "0 0 6px #F2532A",
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="relative z-10" style={{ filter: "drop-shadow(0 0 14px rgba(242,83,42,0.55))" }}>
        <WarpLogo size={52} />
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
    <>
      {/* Inject keyframes once */}
      <style>{`
        @keyframes authFloat {
          from { transform: translate(-50%,-50%) scale(1); }
          to   { transform: translate(-50%,-50%) scale(1.18) translate(12px,-8px); }
        }
        @keyframes authSlideUp {
          from { opacity: 0; transform: translateY(22px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div className="min-h-screen lg:grid lg:grid-cols-[55%_45%]">
        {/* Left: dark/black animated showcase */}
        <AuthShowcase />

        {/* Mobile strip (visible only < lg) */}
        <MobileStrip />

        {/* Right: white panel with animated orbs */}
        <main
          id="main-content"
          className="relative flex min-h-[calc(100vh-110px)] items-center overflow-hidden bg-white lg:min-h-screen"
        >
          <WhiteOrbs />
          <div className="relative z-10 w-full">
            <AuthForm redirectTo={target} />
          </div>
        </main>
      </div>
    </>
  );
}

export { redirect };
