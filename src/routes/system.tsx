import { createFileRoute } from "@tanstack/react-router";
import { PageShell, P, Section } from "@/components/site/PageShell";
import { BACKEND_LAYERS, COUNTS, REQUEST_FLOW } from "@/lib/backend-map";

const URL = "https://blackwhole.online/system";

export const Route = createFileRoute("/system")({
  head: () => ({
    meta: [
      { title: "System map — what runs behind Black Whole" },
      {
        name: "description",
        content:
          "A read-only map of the backend that runs behind every Black Whole build: entry points, agent runtime, model routing, data layer, publishing and observability.",
      },
      { property: "og:title", content: "System map — what runs behind Black Whole" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: SystemMap,
});

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div
      className="rounded-2xl px-4 py-3"
      style={{ background: P.card, border: `1px solid ${P.border}` }}
    >
      <div className="text-[24px] font-bold tracking-[-0.02em]" style={{ color: P.text }}>
        {value}
      </div>
      <div className="mt-0.5 text-[12px] uppercase tracking-[0.08em]" style={{ color: P.muted }}>
        {label}
      </div>
    </div>
  );
}

function SystemMap() {
  return (
    <PageShell
      eyebrow="Temporary · internal view"
      title="What actually runs behind your build"
      intro="Every request on this site moves through the same six layers: an entry point that validates you, an agent runtime that does the work, a model gateway that routes it, a database that remembers it, and a publishing path that ships it. This page describes those layers honestly, including the parts that exist only because something once failed."
      updated="November 4, 2026"
    >
      <div
        className="rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed"
        style={{ background: P.card, border: `1px solid ${P.border}`, color: P.muted }}
      >
        This is a temporary page. It contains no keys, no tokens, no environment values, no
        customer data and no controls. Nothing here can change the system. It is a map, not a
        console.
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat value={String(COUNTS.apiEndpoints)} label="API endpoints" />
        <Stat value={String(COUNTS.serverModules)} label="Server modules" />
        <Stat value={String(COUNTS.serverFunctions)} label="Server functions" />
        <Stat value={String(COUNTS.coreTables)} label="Core tables" />
        <Stat value={String(COUNTS.databaseMigrations)} label="Migrations" />
      </div>

      <Section title="The path one prompt takes">
        <ol className="space-y-2.5">
          {REQUEST_FLOW.map((s) => (
            <li key={s.step} className="flex gap-3">
              <span
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
                style={{ background: P.card, border: `1px solid ${P.border}`, color: P.text }}
              >
                {s.step}
              </span>
              <span>
                <span className="font-semibold" style={{ color: P.text }}>
                  {s.where}
                </span>
                <span style={{ color: P.muted }}> — {s.what}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      {BACKEND_LAYERS.map((layer) => (
        <Section key={layer.id} title={layer.title}>
          <p style={{ color: P.muted }}>{layer.summary}</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {layer.nodes.map((node) => (
              <div
                key={node.name}
                className="rounded-2xl px-4 py-3"
                style={{ background: P.card, border: `1px solid ${P.border}` }}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-[14.5px] font-bold" style={{ color: P.text }}>
                    {node.name}
                  </span>
                  {node.path && (
                    <code
                      className="rounded px-1.5 py-0.5 text-[11.5px]"
                      style={{ background: P.bg, border: `1px solid ${P.border}`, color: P.muted }}
                    >
                      {node.path}
                    </code>
                  )}
                </div>
                <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: P.muted }}>
                  {node.what}
                </p>
              </div>
            ))}
          </div>
        </Section>
      ))}

      <Section title="The rule these layers exist to keep">
        <p>
          A build is only reported as finished when the work was actually verified: the files
          exist, dependencies resolve, the app compiles and the preview answers. Everything else
          on this page supports that single claim. When verification fails, the system says so
          instead of guessing, and when a provider fails, the next one takes the request without
          you having to notice.
        </p>
      </Section>
    </PageShell>
  );
}
