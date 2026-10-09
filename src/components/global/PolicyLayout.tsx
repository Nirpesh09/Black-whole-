// ---------------------------------------------------------------------------
// Shared layout for the legal/policy pages (Privacy, Terms, Cookies).
// ---------------------------------------------------------------------------
import type { ReactNode } from "react";

const LAST_UPDATED = "October 9, 2026";

export function PolicyLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-black text-zinc-300">
      <div className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        <a
          href="/"
          className="text-xs font-medium text-zinc-500 transition hover:text-zinc-200"
        >
          ← Back to Black Whole
        </a>
        <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-xs text-zinc-500">Last updated: {LAST_UPDATED}</p>
        <article className="mt-10 space-y-8 text-sm leading-relaxed">{children}</article>
        <footer className="mt-16 border-t border-white/10 pt-6 text-xs text-zinc-500">
          Questions about this page? Contact us at{" "}
          <a
            href="mailto:hello@blackwhole.online"
            className="text-zinc-300 underline decoration-zinc-700 underline-offset-2 hover:text-white"
          >
            hello@blackwhole.online
          </a>
          .
        </footer>
      </div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      <div className="mt-3 space-y-3 text-zinc-400">{children}</div>
    </section>
  );
}
