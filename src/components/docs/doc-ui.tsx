import type { ReactNode } from "react";

/** Shared typography for the documentation section. */

export function DocTitle({ children, kicker }: { children: ReactNode; kicker?: string }) {
  return (
    <header className="mb-8 border-b border-border pb-6">
      {kicker && (
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
          {kicker}
        </p>
      )}
      <h1 className="font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl">{children}</h1>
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
  return <h3 className="mt-7 mb-2 font-display text-base font-semibold text-foreground">{children}</h3>;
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
