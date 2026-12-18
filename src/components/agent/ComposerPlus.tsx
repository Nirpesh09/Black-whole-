import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  Globe,
  Search,
  Sparkles,
  Plug,
  Database,
  Terminal,
  BarChart3,
  Paperclip,
} from "lucide-react";
import { useMe } from "@/hooks/use-me";

/** Matches bare and full URLs typed into the composer. */
export const URL_RE =
  /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?)\b/gi;

export function detectUrls(text: string): string[] {
  const found = text.match(URL_RE) ?? [];
  return Array.from(new Set(found));
}

/**
 * Mirror layer rendered behind the transparent textarea so detected website
 * URLs light up green exactly where they were typed.
 */
export function UrlHighlightOverlay({ value }: { value: string }) {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  URL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_RE.exec(value)) !== null) {
    if (m.index > last) nodes.push(value.slice(last, m.index));
    nodes.push(
      <mark
        key={`${m.index}-${m[0]}`}
        className="rounded px-0.5"
        style={{ background: "rgba(22,163,74,0.16)", color: "#15803D" }}
      >
        {m[0]}
      </mark>,
    );
    last = m.index + m[0].length;
  }
  if (last < value.length) nodes.push(value.slice(last));

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 max-h-40 overflow-hidden whitespace-pre-wrap px-3 py-2 text-sm leading-6"
      style={{ color: "transparent" }}
    >
      {nodes}
    </div>
  );
}

type Action = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint: string;
  prompt?: string;
  to?: string;
};

const CORE: Action[] = [
  {
    icon: Globe,
    label: "Browse a website",
    hint: "Open a real page and screenshot it",
    prompt: "Open https:// and tell me what's on the page",
  },
  {
    icon: Search,
    label: "Deep research",
    hint: "Live web search with sources",
    prompt: "Research this and cite live sources: ",
  },
  {
    icon: Sparkles,
    label: "Build a website",
    hint: "Generate a full site from a prompt",
    prompt: "Build me a website for ",
  },
  {
    icon: BarChart3,
    label: "Analyze a project",
    hint: "Ground answers in your project data",
    prompt: "Analyze my project ",
  },
];

const INTEGRATIONS: Action[] = [
  { icon: Plug, label: "MCP server", hint: "Claude · ChatGPT · Gemini", to: "/agent/mcp" },
  { icon: Plug, label: "Integrations", hint: "One-click connect", to: "/agent/connectors" },
  { icon: Database, label: "Backend & data", hint: "Already connected", to: "/agent/connectors" },
];

const OWNER: Action[] = [
  { icon: Terminal, label: "Black Whole Master", hint: "Owner control console", to: "/warp-master" },
];

export function ComposerPlusMenu({
  onPrompt,
  onFiles,
}: {
  onPrompt: (text: string) => void;
  onFiles?: (files: File[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 8, bottom: 56 });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: me } = useMe();
  const isOwner = !!me?.isOwner;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (!open || !ref.current) return;
    const place = () => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      setPosition({ left: Math.min(rect.left, window.innerWidth - 272), bottom: window.innerHeight - rect.top + 8 });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  const Section = ({ title, items }: { title: string; items: Action[] }) => (
    <div className="py-1">
      <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide" style={{ color: "#9A9A93" }}>
        {title}
      </p>
      {items.map((a) => {
        const inner = (
          <>
            <a.icon className="h-4 w-4 shrink-0" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{a.label}</span>
              <span className="block truncate text-[11px]" style={{ color: "#6B6B6B" }}>
                {a.hint}
              </span>
            </span>
          </>
        );
        const cls =
          "flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-[#F3F3F1]";
        return a.to ? (
          <Link key={a.label} to={a.to} className={cls} style={{ color: "#1A1A1A" }} onClick={() => setOpen(false)}>
            {inner}
          </Link>
        ) : (
          <button
            key={a.label}
            type="button"
            className={cls}
            style={{ color: "#1A1A1A" }}
            onClick={() => {
              onPrompt(a.prompt ?? "");
              setOpen(false);
            }}
          >
            {inner}
          </button>
        );
      })}
    </div>
  );

  const attachFiles = () => {
    fileInputRef.current?.click();
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.txt,.md,.json,.csv,.html,.css,.js,.jsx,.ts,.tsx"
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) onFiles?.(files);
          event.target.value = "";
          setOpen(false);
        }}
      />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="More options"
        aria-expanded={open}
        className="grid h-9 w-9 place-items-center transition hover:bg-[#EDEDEA]"
        style={{ background: "#F3F3F1", color: "#1A1A1A" }}
      >
        <Plus className={`h-4 w-4 transition-transform ${open ? "rotate-45" : ""}`} />
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={menuRef}
          data-composer-actions=""
          className="fixed z-[120] w-64 overflow-hidden border border-border bg-popover text-popover-foreground shadow-elevated"
          style={{ left: Math.max(8, position.left), bottom: position.bottom }}
        >
          <Section title="Agent actions" items={CORE} />
          {onFiles && (
            <>
              <div style={{ borderTop: "1px solid #EFEFEC" }} />
              <button
                type="button"
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-[#F3F3F1]"
                style={{ color: "#1A1A1A" }}
                onClick={attachFiles}
              >
                <Paperclip className="h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">Attach files</span>
                  <span className="block truncate text-[11px]" style={{ color: "#6B6B6B" }}>
                    Add screenshots, docs, or code context
                  </span>
                </span>
              </button>
            </>
          )}
          <div style={{ borderTop: "1px solid #EFEFEC" }} />
          <Section title="Connect" items={INTEGRATIONS} />
          {isOwner && (
            <>
              <div style={{ borderTop: "1px solid #EFEFEC" }} />
              <Section title="Owner" items={OWNER} />
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
