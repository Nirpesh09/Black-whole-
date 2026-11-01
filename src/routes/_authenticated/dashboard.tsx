import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ChevronRight,
  Clock,
  FolderKanban,
  LayoutTemplate,
  LogOut,
  Search,
  Settings,
  Zap,
  Rocket,
  Briefcase,
  ShoppingBag,
  LayoutDashboard,
  Gamepad2,
  Lock,
} from "lucide-react";
import { createProject, listProjects } from "@/lib/projects.functions";
import { getProject } from "@/lib/projects.functions";
import { getGameByProjectId } from "@/lib/games.functions";
import { GameBuilderPage } from "./agent.games";
import { GameWorkspace, type BuiltSite } from "@/components/workspace/GameWorkspace";
import { useSubscription } from "@/hooks/useSubscription";
import { WEBSITE_TEMPLATES, type WebsiteTemplate } from "@/lib/website-templates/catalog";
import { PromptBar } from "@/components/ui/PromptBar";
import { SilkBackground } from "@/components/ui/silk-background";
import { CommandPalette, openCommandPalette } from "@/components/dashboard-v3/command-palette";
import { WarpLogo } from "@/components/WarpLogo";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// ── Inlined ShaderBackground (p5.js WebGL noise) ──
// Shader code remains the same
const vertShader = `attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 vTexCoord;

void main() {
  vTexCoord = aTexCoord;
  vec4 pos = vec4(aPosition, 1.0);
  pos.xy = pos.xy * 2.0 - 1.0;
  gl_Position = pos;
}`;

const fragShader = `#ifdef GL_ES
precision highp float;  // Changed from mediump to highp for better precision
#endif

varying vec2 vTexCoord;
uniform vec2 u_resolution;
uniform float u_time;
uniform float uScale;

// Simplex noise (Ashima Arts)
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0,1.0/3.0);
  const vec4 D = vec4(0.0,0.5,1.0,2.0);  // Added explicit decimals
  vec3 i = floor(v + dot(v,C.yyy));
  vec3 x0 = v - i + dot(i,C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod(i,289.0);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0,i1.z,i2.z,1.0))
    + i.y + vec4(0.0,i1.y,i2.y,1.0))
    + i.x + vec4(0.0,i1.x,i2.x,1.0));
  float n_ = 0.142857142857; // 1.0/7.0
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  // mod(p,7*7)
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

// Bayer dithering
float Bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x/2.0 + a.y*a.y*0.75);
}
#define Bayer4(a)  (Bayer2(0.5*(a))*0.25 + Bayer2(a))
#define Bayer8(a)  (Bayer4(0.5*(a))*0.25 + Bayer2(a))
#define Bayer16(a) (Bayer8(0.5*(a))*0.25 + Bayer2(a))
#define Bayer32(a) (Bayer16(0.5*(a))*0.25 + Bayer2(a))

void main() {
  vec2 uv = (gl_FragCoord.xy / u_resolution);
  uv.x *= u_resolution.x/u_resolution.y;

  float t = u_time * 0.5;
  float n1 = snoise(vec3(uv, t));
  float n2 = snoise(vec3(uv + 5.0, t * 1.2));
  float gray = mix(n1, n2, 0.5) * 0.5 + 0.5;

  float d = step(Bayer32(gl_FragCoord.xy * uScale), gray);
  gl_FragColor = vec4(vec3(d), 1.0);
}`;

function ShaderBackground({
  className = '',
  scale = 0.5,
}) {
  const containerRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    let gl = null;
    try {
      gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    } catch (e) {
      setError('WebGL is not supported in your browser');
      return;
    }
    if (!gl) {
      setError('WebGL is not supported in your browser');
      return;
    }

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'shader compile failed');
      }
      return sh;
    };

    let prog;
    try {
      const vs = compile(gl.VERTEX_SHADER, vertShader);
      const fs = compile(gl.FRAGMENT_SHADER, fragShader);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || 'program link failed');
      }
    } catch (e) {
      console.error('Shader error:', e);
      setError('Failed to compile shader: ' + e.message);
      return;
    }

    gl.useProgram(prog);

    // Full-screen quad
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1,
    ]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'aPosition');
    const aTex = gl.getAttribLocation(prog, 'aTexCoord');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aTex);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.vertexAttribPointer(aTex, 2, gl.FLOAT, false, 16, 8);

    const uRes = gl.getUniformLocation(prog, 'u_resolution');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uScale = gl.getUniformLocation(prog, 'uScale');

    const timeOffset = Math.random() * 100;
    let raf = 0;
    let cancelled = false;

    const resize = () => {
      const w = container.offsetWidth || window.innerWidth;
      const h = container.offsetHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    const start = performance.now();
    const draw = () => {
      if (cancelled) return;
      const t = (performance.now() - start) / 1000 + timeOffset;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uScale, scale);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      if (canvas.parentNode === container) container.removeChild(canvas);
    };
  }, [scale]);

  return (
    <>
      <div
        ref={containerRef}
        className={`shader-bg ${className}`}
        role="img"
        aria-label="Procedural noise shader background"
        style={{ width: '100%', height: '100%' }}
      />
      {error && (
        <div style={{
          position: 'fixed',
          bottom: 10,
          left: 10,
          background: 'rgba(255,0,0,0.7)',
          padding: '10px',
          color: 'white',
          zIndex: 1000
        }}>
          Shader Error: {error}
        </div>
      )}
    </>
  );
}



export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Black Whole" },
      { name: "description", content: "What do you want to build?" },
      { property: "og:title", content: "Dashboard — Black Whole" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardHome,
});

type Project = {
  id: string;
  name?: string | null;
  slug?: string | null;
  status?: string | null;
  published?: boolean | null;
  prompt?: string | null;
  updated_at?: string | null;
};

/* ── Suggestion chips ─────────────────────────────────────────────────── */

const SUGGESTIONS = [
  { icon: Rocket, label: "SaaS landing page", prompt: "Build a modern SaaS landing page with hero, features, pricing, and testimonials sections. Dark theme with indigo accents." },
  { icon: Briefcase, label: "Portfolio", prompt: "Build a stunning personal portfolio website with hero, about, projects gallery, and contact sections." },
  { icon: ShoppingBag, label: "E-commerce store", prompt: "Build an e-commerce store with product grid, product detail views, cart, and checkout flow." },
  { icon: LayoutDashboard, label: "AI dashboard", prompt: "Build an analytics dashboard with stat cards, charts, data tables, and a sidebar navigation. Dark theme." },
];

/* ── Rotating hero phrases ─────────────────────────────────────────────── */

const HERO_PHRASES = [
  "What do you want to build?",
  "It's 100% free, start building",
  "Ship your idea tonight",
];

function RotatingHeadline() {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % HERO_PHRASES.length);
    }, 3500);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  return (
    <h1 className="flex min-h-[3.2em] items-center justify-center text-center text-4xl font-semibold tracking-tight text-white drop-shadow-[0_2px_20px_rgba(0,0,0,0.6)] sm:text-5xl md:text-6xl">
      <AnimatePresence mode="wait">
        <motion.span
          key={index}
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -24 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="block"
        >
          {HERO_PHRASES[index]}
        </motion.span>
      </AnimatePresence>
    </h1>
  );
}

/* ── Featured templates ───────────────────────────────────────────────── */

const FEATURED_TEMPLATES: WebsiteTemplate[] = (() => {
  const pick = (category: WebsiteTemplate["category"]) =>
    WEBSITE_TEMPLATES.find((t) => t.category === category);
  return ([
    "saas",
    "portfolio",
    "ecommerce",
    "restaurant",
    "agency",
    "blog",
    "fitness",
    "startup",
  ] as WebsiteTemplate["category"][])
    .map(pick)
    .filter((t): t is WebsiteTemplate => Boolean(t));
})();

/* ── Helpers ──────────────────────────────────────────────────────────── */

function relativeTime(iso?: string | null): string {
  if (!iso) return "just now";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "just now";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

const CARD_GRADIENTS = [
  "bg-zinc-800",
  "bg-zinc-700",
  "bg-neutral-800",
  "bg-stone-800",
  "bg-zinc-900",
  "bg-neutral-700",
];

function gradientFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CARD_GRADIENTS[h % CARD_GRADIENTS.length];
}

function projectTitle(p: Project): string {
  if (p.name && p.name !== "New Project") return p.name;
  if (p.prompt) {
    const words = p.prompt.trim().split(/\s+/).slice(0, 6).join(" ");
    return words.length > 42 ? words.slice(0, 42) + "…" : words;
  }
  return "Untitled project";
}

/* ── Profile dropdown ─────────────────────────────────────────────────── */

function ProfileMenu({ projects }: { projects: Project[] }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const initial = (user?.email?.[0] ?? "B").toUpperCase();
  const recent = projects.slice(0, 5);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
    } catch {
      /* ignore */
    }
    navigate({ to: "/auth" });
  };

  return (
    <div ref={menuRef} className="relative">
      <motion.button
        whileHover={reduceMotion ? undefined : { scale: 1.06 }}
        whileTap={reduceMotion ? undefined : { scale: 0.94 }}
        transition={{ type: "spring", stiffness: 400, damping: 20 }}
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-full bg-zinc-700 text-sm font-semibold text-white ring-2 ring-transparent transition-shadow",
          open && "ring-indigo-400/60",
        )}
      >
        {initial}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            className="absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-2xl border border-white/10 bg-[#101014]/95 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl"
          >
            {/* User header */}
            <div className="border-b border-white/[0.07] px-5 py-4">
              <p className="truncate text-sm font-semibold text-white">
                {user?.email ?? "Account"}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">Personal workspace</p>
            </div>

            {/* My projects */}
            <div className="px-2 py-2">
              <p className="px-3 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                My projects
              </p>
              {recent.length === 0 ? (
                <p className="px-3 py-3 text-[13px] text-zinc-500">
                  No projects yet — describe an idea above to start.
                </p>
              ) : (
                recent.map((p) => (
                  <Link
                    key={p.id}
                    to="/workspace/$projectId"
                    params={{ projectId: p.id }}
                    onClick={() => setOpen(false)}
                    className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/[0.06]"
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-sm font-semibold text-white",
                        gradientFor(p.id),
                      )}
                    >
                      {projectTitle(p).charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-zinc-100">
                        {projectTitle(p)}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        {relativeTime(p.updated_at)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-zinc-600 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-white group-hover:opacity-100" />
                  </Link>
                ))
              )}
              <Link
                to="/projects"
                onClick={() => setOpen(false)}
                className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-medium text-indigo-300 transition-colors hover:bg-indigo-500/10 hover:text-indigo-200"
              >
                <FolderKanban className="h-4 w-4" />
                View all projects
              </Link>
            </div>

            {/* Footer actions */}
            <div className="border-t border-white/[0.07] px-2 py-2">
              <Link
                to="/settings"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <Settings className="h-4 w-4 text-zinc-500" />
                Settings
              </Link>
              <button
                onClick={signOut}
                disabled={signingOut}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] text-zinc-300 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4 text-zinc-500" />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Top bar ──────────────────────────────────────────────────────────── */

const NAV_LINKS = [
  { label: "Projects", to: "/projects" },
  { label: "Templates", to: "/templates" },
  { label: "Connectors", to: "/agent/connectors" },
  { label: "Docs", to: "/docs" },
] as const;

function TopBar({
  projects,
  mode,
  onModeChange,
  gameLocked,
}: {
  projects: Project[];
  mode: "normal" | "game";
  onModeChange: (m: "normal" | "game") => void;
  gameLocked: boolean;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-black/40 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-6">
        <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="Black Whole home">
          <WarpLogo size={26} animated={false} />
        </Link>

        {/* Center nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-full px-3.5 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <button
          onClick={openCommandPalette}
          className="group mx-auto hidden h-9 w-full max-w-xs items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-500 transition-colors hover:border-white/20 hover:bg-white/[0.07] hover:text-zinc-300 sm:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 text-left">Search…</span>
          <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-3 sm:ml-0">
          {/* ── Normal / Game mode slider ── */}
          <div className="flex items-center rounded-full border border-white/10 bg-white/[0.05] p-1">
            {(["normal", "game"] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  onClick={() => onModeChange(m)}
                  className="relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                  aria-pressed={active}
                  title={m === "game" && gameLocked ? "Game Builder — Pro feature" : m === "normal" ? "Normal mode" : "Game Builder"}
                >
                  {active && (
                    <motion.span
                      layoutId="dashboard-mode-thumb"
                      className="absolute inset-0 rounded-full bg-white"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 flex items-center gap-1.5 transition-colors",
                      active ? "text-black" : "text-zinc-400 hover:text-white",
                    )}
                  >
                    {m === "game" && <Gamepad2 className="h-3.5 w-3.5" />}
                    {m === "game" ? "Game" : "Normal"}
                    {m === "game" && gameLocked && (
                      <Lock className="h-3 w-3 text-amber-500" aria-label="Pro feature" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <Link
            to="/docs/credits"
            className="flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/[0.08] px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-400/[0.14]"
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Credits</span>
          </Link>
          <ProfileMenu projects={projects} />
        </div>
      </div>
    </header>
  );
}

/* ── Template card ────────────────────────────────────────────────────── */

function TemplateCard({
  template,
  onUse,
}: {
  template: WebsiteTemplate;
  onUse: (t: WebsiteTemplate) => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      initial={false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      onClick={() => onUse(template)}
      className="group w-72 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416] text-left transition-colors hover:border-white/[0.16]"
    >
      {/* Real generated preview thumbnail (graceful gradient fallback until JPGs are uploaded) */}
      <div className="relative h-36 overflow-hidden bg-zinc-800">
        <img
          src={`/templates/thumbs/${template.category}.jpg`}
          alt={`${template.name} preview`}
          loading="lazy"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black">
            Use template
          </span>
        </div>
      </div>
      <div className="p-3.5">
        <h4 className="truncate text-sm font-semibold text-white">{template.name}</h4>
        <p className="mt-0.5 truncate text-xs capitalize text-zinc-500">{template.category}</p>
      </div>
    </motion.button>
  );
}

/* ── Main dashboard ───────────────────────────────────────────────────── */

/**
 * Inline game studio for the dashboard's game mode: when a game project is
 * created here, it builds right here (same GameWorkspace as the standalone
 * studio route) instead of redirecting the user to another workplace.
 */
function GameStudioInline({ projectId, onBack }: { projectId: string; onBack: () => void }) {
  const qc = useQueryClient();
  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => getProject({ data: { id: projectId } }),
  });
  const gameQ = useQuery({
    queryKey: ["game-project", projectId],
    queryFn: () => getGameByProjectId({ data: { projectId } }),
  });
  const [html, setHtml] = useState<string>("");

  useEffect(() => {
    if (projectQ.data?.preview_html) setHtml(projectQ.data.preview_html);
  }, [projectQ.data?.preview_html]);

  // Brand-new game: auto-start from its enriched brief (the plan wizard
  // already folded the answers into the prompt — build at once, no questions).
  const seedPrompt =
    projectQ.data?.prompt && !projectQ.data?.preview_html ? projectQ.data.prompt : null;

  const onSite = (site: BuiltSite) => {
    setHtml(site.html);
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["games"] });
    qc.invalidateQueries({ queryKey: ["game-project", projectId] });
  };

  if (gameQ.isLoading || projectQ.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111]">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <span className="h-2 w-2 animate-ping rounded-full bg-violet-400" />
          Opening the game studio…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111111] text-white">
      <button
        type="button"
        onClick={onBack}
        className="fixed left-4 top-4 z-50 rounded-full border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-zinc-300 backdrop-blur transition hover:bg-black/90 hover:text-white"
      >
        ← Games
      </button>
      <GameWorkspace
        projectId={projectId}
        projectName={projectQ.data?.name ?? (gameQ.data?.title || "Game Project")}
        projectPrompt={projectQ.data?.prompt ?? gameQ.data?.plan?.concept}
        game={gameQ.data ?? null}
        initialPrompt={seedPrompt}
        html={html || projectQ.data?.preview_html || ""}
        onSite={onSite}
        onVerifiedEdit={() => qc.invalidateQueries({ queryKey: ["project", projectId] })}
      />
    </div>
  );
}

function DashboardHome() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [prompt, setPrompt] = useState("");
  const [starting, setStarting] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const makeProject = useServerFn(createProject);
  const listFn = useServerFn(listProjects);
  const queryClient = useQueryClient();

  // Prime the project list caches with the newly created project so the
  // dashboard, profile dropdown and projects page show it instantly without
  // waiting for a refetch.
  const primeProjectCaches = (project: { id: string }) => {
    for (const key of [["projects"], ["projects-page"]]) {
      queryClient.setQueryData(key, (old: unknown) => {
        const list = Array.isArray(old) ? old : [];
        if (list.some((p) => (p as { id?: string })?.id === project.id)) return old;
        return [project, ...list];
      });
    }
  };

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => listFn(),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openCommandPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const startBuild = async (text: string) => {
    const brief = text.trim();
    if (!brief || starting) return;
    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: brief } })) as { id: string };
      primeProjectCaches(project);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true },
      });
    } catch (err) {
      // Never swallow this silently again: a failed createProject used to look
      // exactly like a dead Send button (text stays, no error, no project).
      setStarting(false);
      toast.error(
        err instanceof Error && err.message
          ? `Could not start your project: ${err.message}`
          : "Could not start your project. Please try again.",
      );
    }
  };

  const useTemplate = async (t: WebsiteTemplate) => {
    if (starting) return;
    setStarting(true);
    try {
      const project = (await makeProject({ data: { prompt: t.prompt } })) as { id: string };
      primeProjectCaches(project);
      navigate({
        to: "/workspace/$projectId",
        params: { projectId: project.id },
        search: { fresh: true, template: t.id },
      });
    } catch (err) {
      setStarting(false);
      toast.error(
        err instanceof Error && err.message
          ? `Could not start from this template: ${err.message}`
          : "Could not start from this template. Please try again.",
      );
    }
  };

  const projectList = projects as Project[];

  // Normal / Game dashboard mode (Game = Game Builder portal, Pro-locked).
  const [mode, setMode] = useState<"normal" | "game">("normal");
  const { isPro, loading: subLoading } = useSubscription();
  // When a game project is created from the dashboard's game mode, build it
  // right here instead of redirecting to another workplace.
  const [buildingProjectId, setBuildingProjectId] = useState<string | null>(null);

  // Game mode = full-site takeover: the whole page becomes the Game Builder
  // portal (dark #111111 world with its own header; "Dashboard" link returns
  // to normal mode). Free users get the full-page lock screen instead.
  if (mode === "game") {
    if (buildingProjectId) {
      return <GameStudioInline projectId={buildingProjectId} onBack={() => setBuildingProjectId(null)} />;
    }
    return (
      <div className="min-h-screen bg-[#111111] text-white">
        <CommandPalette />
        <GameBuilderPage onProjectCreated={setBuildingProjectId} />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-black text-white">
      {/* Shader background (p5.js WebGL noise, behind content) */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <ShaderBackground />
      </div>
      <TopBar
        projects={projectList}
        mode={mode}
        onModeChange={setMode}
        gameLocked={!subLoading && !isPro}
      />
      <CommandPalette />
      <main className="relative z-10 mx-auto max-w-6xl px-6">
        {/* ── Hero: prompt-first ── */}
        <motion.section
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col items-center justify-center px-6 py-16 text-center"
        >
          <RotatingHeadline />
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-zinc-300 drop-shadow-[0_1px_12px_rgba(0,0,0,0.8)]">
            Describe your idea and Black Whole turns it into a real, working web app — design,
            code, and deployment handled.
          </p>

          <div className="mt-8">
            <PromptBar
              value={prompt}
              onChange={setPrompt}
              onSubmit={startBuild}
              sending={starting}
              maxLength={4000}
              defaultLayout="wide"
              externalTextareaRef={promptRef}
              placeholder="Describe the app you want to build…"
            />
          </div>

          {/* Suggestion chips */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <motion.button
                key={s.label}
                whileHover={reduceMotion ? undefined : { scale: 1.04, y: -1 }}
                whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                transition={{ type: "spring", stiffness: 400, damping: 22 }}
                onClick={() => {
                  setPrompt(s.prompt);
                  promptRef.current?.focus();
                }}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/50 px-3.5 py-1.5 text-[13px] text-zinc-200 backdrop-blur-md transition-colors hover:border-indigo-400/40 hover:bg-indigo-500/[0.15] hover:text-white"
              >
                <s.icon className="h-3.5 w-3.5 text-indigo-300" />
                {s.label}
              </motion.button>
            ))}
          </div>
        </motion.section>

        {/* ── Templates (on scroll) ── */}
        <motion.section
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="relative -mx-6 mt-0 border-t border-white/[0.08] bg-[#0A0A0B] px-6 py-16 sm:py-20"
        >
          {/* Top glow divider */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent" />
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <LayoutTemplate className="h-5 w-5 text-indigo-300" />
              <h2 className="text-xl font-semibold tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]">
                Start from a template
              </h2>
            </div>
            <Link
              to="/templates"
              className="group flex items-center gap-1 text-sm text-zinc-300 transition-colors hover:text-white"
            >
              Browse all 204
              <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {FEATURED_TEMPLATES.map((t) => (
              <TemplateCard key={t.id} template={t} onUse={useTemplate} />
            ))}
          </div>
        </motion.section>

        {/* ── Brand section ── */}
        <motion.section
          initial={false}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="relative -mx-6 flex flex-col items-center justify-center border-t border-white/[0.08] bg-[#0A0A0B] px-6 py-20 sm:py-28 text-center"
        >
          <motion.h2
            initial={false}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="bg-gradient-to-b from-white via-zinc-200 to-zinc-500 bg-clip-text text-6xl font-bold tracking-tight text-transparent drop-shadow-[0_4px_30px_rgba(0,0,0,0.5)] sm:text-8xl"
          >
            Black Whole
          </motion.h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-300 drop-shadow-[0_1px_12px_rgba(0,0,0,0.8)]">
            The AI that builds your ideas into real websites.
          </p>

          <div className="mx-auto mt-10 grid max-w-3xl gap-4 text-left sm:grid-cols-3">
            {[
              { icon: Zap, title: "Prompt to website", desc: "Describe it in words. Get a live site in minutes." },
              { icon: Rocket, title: "Publish instantly", desc: "One click and your site is live for the world." },
              { icon: LayoutTemplate, title: "100% free to start", desc: "No card required. Build your first apps free." },
            ].map((f, i) => (
              <motion.div
                key={f.title}
                initial={false}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.12, ease: "easeOut" }}
                className="rounded-2xl border border-white/10 bg-black/60 p-5 backdrop-blur-md"
              >
                <f.icon className="h-6 w-6 text-indigo-300" />
                <h3 className="mt-3 font-semibold text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{f.desc}</p>
              </motion.div>
            ))}
          </div>

          <motion.button
            whileHover={reduceMotion ? undefined : { scale: 1.04 }}
            whileTap={reduceMotion ? undefined : { scale: 0.96 }}
            transition={{ type: "spring", stiffness: 400, damping: 22 }}
            onClick={() => {
              window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
              promptRef.current?.focus();
            }}
            className="mt-10 inline-flex items-center gap-2 rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black shadow-[0_8px_40px_-8px_rgba(255,255,255,0.4)] transition-shadow hover:shadow-[0_8px_50px_-4px_rgba(255,255,255,0.5)]"
          >
            Start building free
            <ArrowRight className="h-4 w-4" />
          </motion.button>
        </motion.section>
      </main>
    </div>
  );
}
