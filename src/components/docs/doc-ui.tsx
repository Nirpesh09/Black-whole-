import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Info, PlayCircle } from "lucide-react";

/** Shared typography and blocks for the documentation section. */

export function DocTitle({
  children,
  kicker,
  lede,
}: {
  children: ReactNode;
  kicker?: string;
  lede?: string;
}) {
  return (
    <header className="mb-8 border-b border-border pb-6">
      {kicker && (
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
          {kicker}
        </p>
      )}
      <h1 className="font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl">
        {children}
      </h1>
      {lede && <p className="mt-3 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{lede}</p>}
    </header>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mb-8 text-lg leading-relaxed text-muted-foreground">{children}</p>;
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="mt-12 mb-3 scroll-mt-24 font-display text-xl font-semibold text-foreground sm:text-2xl"
    >
      {children}
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-7 mb-2 font-display text-base font-semibold text-foreground">{children}</h3>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-[15px] leading-[1.75] text-muted-foreground">{children}</p>;
}

export function UL({ children }: { children: ReactNode }) {
  return (
    <ul className="mb-5 ml-5 list-disc space-y-2 text-[15px] leading-[1.7] text-muted-foreground">
      {children}
    </ul>
  );
}

export function OL({ children }: { children: ReactNode }) {
  return (
    <ol className="mb-5 ml-5 list-decimal space-y-2 text-[15px] leading-[1.7] text-muted-foreground">
      {children}
    </ol>
  );
}

export function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-6 rounded-xl border border-primary/25 bg-primary/5 p-4">
      <p className="mb-1 text-sm font-semibold text-primary">{title}</p>
      <div className="text-[14px] leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

/**
 * Callout — a toned aside. Three tones only, each with a real job:
 * info explains, warn prevents a mistake, success confirms the happy path.
 */
export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn" | "success";
  title?: string;
  children: ReactNode;
}) {
  const map = {
    info: {
      Icon: Info,
      wrap: "border-border bg-muted/50",
      icon: "text-foreground",
    },
    warn: {
      Icon: AlertTriangle,
      wrap: "border-amber-500/30 bg-amber-500/[0.07]",
      icon: "text-amber-600",
    },
    success: {
      Icon: CheckCircle2,
      wrap: "border-emerald-500/30 bg-emerald-500/[0.07]",
      icon: "text-emerald-600",
    },
  }[tone];
  const { Icon } = map;
  return (
    <div className={`my-6 flex gap-3 rounded-xl border p-4 ${map.wrap}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${map.icon}`} aria-hidden />
      <div className="min-w-0 text-[14px] leading-relaxed text-muted-foreground">
        {title && <p className="mb-1 font-semibold text-foreground">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/** Steps — a numbered walkthrough with real titles, not a bare list. */
export function Steps({ children }: { children: ReactNode }) {
  return <div className="my-6 space-y-3">{children}</div>;
}

export function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex gap-3.5 rounded-xl border border-border bg-card p-4">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[12px] font-bold text-background">
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-[14.5px] font-semibold text-foreground">{title}</p>
        {children && (
          <div className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{children}</div>
        )}
      </div>
    </div>
  );
}

/** FeatureGrid — scannable capability cards. */
export function FeatureGrid({
  items,
}: {
  items: { title: string; body: string; to?: string }[];
}) {
  return (
    <div className="my-7 grid gap-4 sm:grid-cols-2">
      {items.map((it) => {
        const inner = (
          <>
            <p className="mb-1 text-[14.5px] font-semibold text-foreground">{it.title}</p>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{it.body}</p>
          </>
        );
        return it.to ? (
          <Link
            key={it.title}
            to={it.to}
            className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
          >
            {inner}
          </Link>
        ) : (
          <div key={it.title} className="rounded-xl border border-border bg-card p-4">
            {inner}
          </div>
        );
      })}
    </div>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="mr-1.5 inline-flex items-center rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
      {children}
    </span>
  );
}

/**
 * DocVideo — a real, playable clip inside a guide.
 *
 * Files live in /public/docs/video and are served with the site, so the
 * player works with no third-party embed and no tracking.
 */
export function DocVideo({
  src,
  poster,
  title,
  caption,
}: {
  src: string;
  poster?: string;
  title: string;
  caption?: string;
}) {
  return (
    <figure className="my-7 overflow-hidden rounded-2xl border border-border bg-card">
      <video
        className="aspect-video w-full bg-black"
        controls
        preload="metadata"
        playsInline
        poster={poster}
      >
        <source src={src} type="video/mp4" />
        Your browser does not support embedded video. The clip is available at {src}.
      </video>
      <figcaption className="flex items-start gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
        <PlayCircle className="mt-px h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden />
        <span>
          <span className="font-semibold text-foreground">{title}</span>
          {caption ? ` — ${caption}` : ""}
        </span>
      </figcaption>
    </figure>
  );
}

/** Inline code is phrasing content and can safely appear inside a paragraph. */
export function InlineCode({ children }: { children: ReactNode }) {
  return <code className="break-words rounded bg-muted px-1 py-0.5 text-[0.9em] text-foreground">{children}</code>;
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="my-5 overflow-x-auto rounded-xl border border-border bg-[#080b0d] p-4 text-[13px] leading-relaxed text-foreground">
      <code>{children}</code>
    </pre>
  );
}

export function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="my-6 overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="bg-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-semibold text-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border bg-card">
              {r.map((c, j) => (
                <td key={j} className="px-4 py-3 align-top text-muted-foreground">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
