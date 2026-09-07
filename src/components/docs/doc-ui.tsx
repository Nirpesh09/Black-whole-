import type { ReactNode } from "react";

/** Shared typography for the documentation section. */

export function DocTitle({ children, kicker }: { children: ReactNode; kicker?: string }) {
  return (
    <header className="mb-8 border-b border-[#E5E3DE] pb-6">
      {kicker && (
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F2532A]">
          {kicker}
        </p>
      )}
      <h1 className="text-3xl font-bold leading-tight text-[#1A1A1A] sm:text-4xl">{children}</h1>
    </header>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mb-8 text-lg leading-relaxed text-[#4A4A4A]">{children}</p>;
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="mt-12 mb-3 scroll-mt-24 text-xl font-semibold text-[#1A1A1A] sm:text-2xl"
    >
      {children}
    </h2>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-7 mb-2 text-base font-semibold text-[#1A1A1A]">{children}</h3>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-[15px] leading-[1.75] text-[#4A4A4A]">{children}</p>;
}

export function UL({ children }: { children: ReactNode }) {
  return (
    <ul className="mb-5 ml-5 list-disc space-y-2 text-[15px] leading-[1.7] text-[#4A4A4A]">
      {children}
    </ul>
  );
}

export function OL({ children }: { children: ReactNode }) {
  return (
    <ol className="mb-5 ml-5 list-decimal space-y-2 text-[15px] leading-[1.7] text-[#4A4A4A]">
      {children}
    </ol>
  );
}

export function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="my-6 rounded-xl border border-[#F2532A]/25 bg-[#FFF6F2] p-4">
      <p className="mb-1 text-sm font-semibold text-[#B23A18]">{title}</p>
      <div className="text-[14px] leading-relaxed text-[#6B4A3C]">{children}</div>
    </div>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="my-5 overflow-x-auto rounded-xl border border-[#E5E3DE] bg-[#16120F] p-4 text-[13px] leading-relaxed text-[#F5F3F0]">
      <code>{children}</code>
    </pre>
  );
}

export function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="my-6 overflow-x-auto rounded-xl border border-[#E5E3DE]">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="bg-[#F7F7F5]">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-semibold text-[#1A1A1A]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-[#E5E3DE]">
              {r.map((c, j) => (
                <td key={j} className="px-4 py-3 align-top text-[#4A4A4A]">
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
