import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Brain,
  Folder,
  MessageSquare,
  Plug,
  Settings,
  TerminalSquare,
  Play,
  Sparkles,
  Cpu,
  Globe,
  ShieldCheck,
  Zap,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";
import { useAgentContext } from "@/components/agent/agent-context";

export const Route = createFileRoute("/_authenticated/agent/")({
  head: () => ({
    meta: [
      { title: "Superagent — Black Whole" },
      {
        name: "description",
        content:
          "Chat with Black Whole Superagent while she searches the live web, opens real pages in a browser beside you, and runs real commands.",
      },
      { property: "og:title", content: "Superagent — Black Whole" },
      {
        property: "og:description",
        content:
          "Chat with Black Whole Superagent while she searches the live web, opens real pages in a browser beside you, and runs real commands.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AgentIndex,
});

const QUICK_STARTERS = [
  { label: "Build a modern SaaS pricing calculator", icon: Sparkles },
  { label: "Check Node.js, Python, and Linux kernel versions", icon: Terminal },
  { label: "Open lovable.dev in live browser and inspect layout", icon: Globe },
  { label: "Research top vector database architectures", icon: Zap },
];

const SPECS = [
  {
    icon: Cpu,
    title: "Micro-VM Sandbox",
    value: "Linux 6.1 Container",
    detail: "1.0 vCPU · 2GB RAM · Isolated network",
  },
  {
    icon: Globe,
    title: "Headless Browser",
    value: "Playwright Chromium",
    detail: "Live watch stream & user takeover",
  },
  {
    icon: TerminalSquare,
    title: "Shell Execution",
    value: "Bash & REPL",
    detail: "Package installs & direct script execution",
  },
  {
    icon: Brain,
    title: "Agent Memory",
    value: "Durable KV & Facts",
    detail: "Persistent context preserved across sessions",
  },
];

const CARDS = [
  {
    to: "/agent/chat" as const,
    icon: MessageSquare,
    title: "Agent Chat & Workspace",
    badge: "Primary",
    text: "Interactive dialogue with live web browsing, real-time code generation, and step-by-step thinking.",
  },
  {
    to: "/agent/commands" as const,
    icon: TerminalSquare,
    title: "Console & Shell REPL",
    badge: "Sandbox",
    text: "Execute real shell commands inside a secured cloud micro-VM with direct stdout/stderr streaming.",
  },
  {
    to: "/agent/files" as const,
    icon: Folder,
    title: "Files & Artifacts",
    badge: "Storage",
    text: "Browse, inspect, and manage workspace entities, backend functions, and system configurations.",
  },
  {
    to: "/agent/connectors" as const,
    icon: Plug,
    title: "Integrations & Tools",
    badge: "APIs",
    text: "Link external services, GitHub accounts, databases, and custom MCP connectors.",
  },
  {
    to: "/agent/memory" as const,
    icon: Brain,
    title: "Memory & Learned Facts",
    badge: "Durable",
    text: "Review durable facts, coding preferences, and session activity remembered by your agent.",
  },
  {
    to: "/agent/settings" as const,
    icon: Settings,
    title: "Compute & Agent Settings",
    badge: "Config",
    text: "Control system behavior, custom persona instructions, and runtime execution privileges.",
  },
];

function AgentIndex() {
  const { orbState, activeSteps } = useAgentContext();
  const [prompt, setPrompt] = useState("");
  const navigate = useNavigate();

  const handleLaunch = (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    navigate({
      to: "/agent/chat",
      search: text ? { q: text } : undefined,
    });
  };

  return (
    <div className="space-y-4">
      {/* Replit Agent Hero Command Center */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="replit-panel replit-scanline relative overflow-hidden rounded-2xl border border-white/10 p-6 sm:p-8"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono font-medium text-emerald-400">
              <span className="replit-beacon bg-emerald-500 rounded-full" />
              <span>SUPERAGENT ACTIVE</span>
              <span className="text-muted-foreground/50">·</span>
              <span className="text-muted-foreground">E2B Sandbox Online</span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
              Superagent Studio
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Autonomous AI developer environment. Instruct Superagent to write fullstack code,
              research the live web, test external APIs, and execute commands in an isolated Linux micro-VM.
            </p>
          </div>

          <div className="hidden sm:flex shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-4 shadow-inner">
            <SuperagentLogo size={68} />
          </div>
        </div>

        {/* Replit Quick Prompt Launcher Bar */}
        <div className="relative z-10 mt-6 rounded-xl border border-white/15 bg-black/50 p-2 shadow-2xl backdrop-blur-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLaunch();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <div className="relative flex-1">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Instruct Superagent to build, inspect, or run code..."
                className="w-full rounded-lg bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              className="replit-run-btn flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run Agent</span>
              <kbd className="hidden md:inline rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-mono text-white/80">
                ↵
              </kbd>
            </button>
          </form>

          {/* Quick Starters */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70 mr-1">
              Suggestions:
            </span>
            {QUICK_STARTERS.map(({ label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => handleLaunch(label)}
                className="group flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-foreground font-mono text-[11px]"
              >
                <Icon className="h-3 w-3 text-primary/70 group-hover:text-primary" />
                <span className="truncate max-w-[200px] sm:max-w-none">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Replit Environment Compute Specs Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SPECS.map(({ icon: Icon, title, value, detail }) => (
          <div
            key={title}
            className="replit-panel rounded-xl p-3 sm:p-4 border border-white/10"
          >
            <div className="flex items-center gap-2 text-primary">
              <Icon className="h-4 w-4" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-semibold">
                {title}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-xs sm:text-sm font-semibold text-foreground">
              {value}
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground/80 truncate">
              {detail}
            </div>
          </div>
        ))}
      </div>

      {/* Main Workspace Navigation Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map(({ to, icon: Icon, title, badge, text }, index) => (
          <motion.div
            key={to}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: index * 0.04 }}
          >
            <Link
              to={to}
              className="replit-card group flex h-full flex-col justify-between rounded-xl p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/5 text-primary transition-colors group-hover:border-primary/40 group-hover:bg-primary/20">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                    {badge}
                  </span>
                </div>
                <h2 className="mt-3 text-sm sm:text-base font-semibold text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                  {title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {text}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-1 text-[11px] font-mono font-medium text-primary">
                <span>Launch Surface</span>
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

