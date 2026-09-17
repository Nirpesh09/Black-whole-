import { AlertTriangle, FileCode2, Layers, Link2, Palette, Search } from "lucide-react";
import type { ActivityStep } from "./activity";

/**
 * StepReasoning — turns the REAL tool input/output already captured on an
 * ActivityStep into a readable "why" panel: what the agent actually decided
 * and why, using only fields the backend genuinely returned. Nothing here is
 * invented — every branch reads a field the corresponding tool already sets
 * (see src/routes/api/build-chat.ts). Unknown tools fall back to a plain
 * formatted dump of whatever real data is there.
 */

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border/60 bg-card/60 px-2 py-0.5 text-[11px] text-foreground/80">
      {children}
    </span>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon?: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5 py-1.5">
      {icon && <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>}
      <span className="w-24 shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 flex-1 text-xs leading-5 text-foreground/90">{children}</span>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ol className="space-y-1">
      {items.map((s, i) => (
        <li key={i}>
          <span className="mr-1.5 text-muted-foreground/70">{i + 1}.</span>
          {s}
        </li>
      ))}
    </ol>
  );
}

export function StepReasoning({ step }: { step: ActivityStep }) {
  const name = step.key.replace(/^tool:/, "").split(":")[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out = (step.output ?? {}) as Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inp = (step.input ?? {}) as Record<string, any>;

  // analyze_request — the real brief analysis (product, audience, tone,
  // design direction, palette, pages/sections/files/steps, open questions).
  if (name.includes("analyze_request") && out.analysis) {
    const a = out.analysis;
    return (
      <div className="divide-y divide-border/40">
        <Field label="Reading">"{inp.prompt}"</Field>
        <Field icon={<Layers className="h-3.5 w-3.5" />} label="Product">
          {a.productType} for {a.audience} · {a.tone}
        </Field>
        <Field icon={<Palette className="h-3.5 w-3.5" />} label="Direction">
          {a.designDirection}
        </Field>
        {Array.isArray(a.palette) && a.palette.length > 0 && (
          <Field label="Palette">
            <span className="flex flex-wrap gap-1.5">
              {a.palette.map((c: string, i: number) => (
                <span key={i} className="inline-flex items-center gap-1">
                  <span
                    className="h-3 w-3 rounded-full border border-border/60"
                    style={{ background: /^#|rgb|hsl/.test(c) ? c : undefined }}
                  />
                  <Chip>{c}</Chip>
                </span>
              ))}
            </span>
          </Field>
        )}
        {Array.isArray(a.pages) && a.pages.length > 0 && (
          <Field label="Pages">{a.pages.join(", ")}</Field>
        )}
        {Array.isArray(a.sections) && a.sections.length > 0 && (
          <Field label="Sections">{a.sections.join(", ")}</Field>
        )}
        {Array.isArray(a.steps) && a.steps.length > 0 && (
          <Field label="Plan">
            <List items={a.steps} />
          </Field>
        )}
        {Array.isArray(a.unknowns) && a.unknowns.length > 0 && (
          <div className="flex gap-2.5 py-1.5">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span className="w-24 shrink-0 text-[11px] font-medium uppercase tracking-wide text-amber-600">
              Assumed
            </span>
            <span className="min-w-0 flex-1 text-xs leading-5 text-foreground/90">
              {a.unknowns.join("; ")}
            </span>
          </div>
        )}
      </div>
    );
  }

  // propose_plan — the plan already shown as a card elsewhere, mirrored here
  // for when the checklist row itself is opened.
  if (name.includes("propose_plan") && out.plan) {
    const p = out.plan;
    return (
      <div className="divide-y divide-border/40">
        {p.design_direction && (
          <Field icon={<Palette className="h-3.5 w-3.5" />} label="Design">
            {p.design_direction}
          </Field>
        )}
        {Array.isArray(p.pages) && p.pages.length > 0 && (
          <Field icon={<Layers className="h-3.5 w-3.5" />} label="Pages">
            {p.pages.join(", ")}
          </Field>
        )}
        {Array.isArray(p.sections) && p.sections.length > 0 && (
          <Field label="Sections">{p.sections.join(", ")}</Field>
        )}
        {Array.isArray(p.files) && p.files.length > 0 && (
          <Field icon={<FileCode2 className="h-3.5 w-3.5" />} label="Files">
            {p.files.join(", ")}
          </Field>
        )}
        {Array.isArray(p.steps) && p.steps.length > 0 && (
          <Field label="Steps">
            <List items={p.steps} />
          </Field>
        )}
      </div>
    );
  }

  // web_search — the real query, the answer Tavily returned, and sources.
  if (name.includes("web_search")) {
    const results = Array.isArray(out.results) ? out.results : [];
    return (
      <div className="divide-y divide-border/40">
        <Field icon={<Search className="h-3.5 w-3.5" />} label="Query">"{inp.query ?? out.query}"</Field>
        {out.answer && <Field label="Answer">{out.answer}</Field>}
        {results.length > 0 && (
          <Field icon={<Link2 className="h-3.5 w-3.5" />} label="Sources">
            <ul className="space-y-1.5">
              {results.slice(0, 5).map((r: { title?: string; url: string; snippet?: string }, i: number) => (
                <li key={i} className="min-w-0">
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate text-primary hover:underline"
                  >
                    {r.title || r.url}
                  </a>
                  {r.snippet && (
                    <p className="truncate text-[11px] text-muted-foreground">{r.snippet}</p>
                  )}
                </li>
              ))}
            </ul>
          </Field>
        )}
      </div>
    );
  }

  // browse_website — what the agent actually saw when it opened the page.
  if (name.includes("browse_website")) {
    return (
      <div className="divide-y divide-border/40">
        <Field label="URL">{out.url ?? inp.url}</Field>
        {out.title && <Field label="Title">{out.title}</Field>}
        {typeof out.status === "number" && <Field label="Status">HTTP {out.status}</Field>}
        {out.error && <Field label="Error">{out.error}</Field>}
        {out.text && (
          <Field label="Read">
            <span className="line-clamp-4">{String(out.text).slice(0, 500)}</span>
          </Field>
        )}
      </div>
    );
  }

  // check_site_online — the real reachability check.
  if (name.includes("check_site_online")) {
    return (
      <div className="divide-y divide-border/40">
        <Field label="URL">{out.url ?? inp.url}</Field>
        <Field label="Result">
          {out.online ? `Reachable (HTTP ${out.status})` : `Not reachable${out.error ? ` — ${out.error}` : ""}`}
        </Field>
      </div>
    );
  }

  // read_file / list_files — which real files, how big.
  if (name.includes("read_file")) {
    return (
      <div className="divide-y divide-border/40">
        <Field icon={<FileCode2 className="h-3.5 w-3.5" />} label="File">
          {out.path ?? inp.path}
        </Field>
        {typeof out.bytes === "number" && <Field label="Size">{(out.bytes / 1024).toFixed(1)} KB</Field>}
        {out.error && <Field label="Error">{out.error}</Field>}
      </div>
    );
  }
  if (name.includes("list_files") && Array.isArray(out.files)) {
    return (
      <Field icon={<FileCode2 className="h-3.5 w-3.5" />} label="Files">
        {out.files.length ? out.files.map((f: { path: string }) => f.path).join(", ") : "None yet"}
      </Field>
    );
  }

  // build_website — the real files it actually wrote.
  if (name.includes("build_website") && Array.isArray(out.files)) {
    return (
      <div className="divide-y divide-border/40">
        {inp.design_direction && (
          <Field icon={<Palette className="h-3.5 w-3.5" />} label="Design">
            {inp.design_direction}
          </Field>
        )}
        <Field icon={<FileCode2 className="h-3.5 w-3.5" />} label="Wrote">
          {out.files.map((f: { path: string; bytes?: number }) => f.path).join(", ")}
        </Field>
      </div>
    );
  }

  // Fallback — no known shape, show whatever real summary/detail exists.
  const fallback = out.summary ?? step.detail ?? inp.prompt;
  if (fallback) return <p className="text-xs leading-5 text-foreground/80">{String(fallback)}</p>;
  return <p className="text-xs text-muted-foreground">No further detail was returned for this step.</p>;
}
