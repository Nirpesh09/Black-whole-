import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { beginGithubOAuth } from "@/lib/github.functions";
import {
  CONNECTOR_META,
  getAgentConnections,
  missingConnectors,
  type ConnectionSnapshot,
} from "@/lib/agent-connectors.functions";

/**
 * ConnectorSuggestionCard — the activity-panel suggestion.
 *
 * When a run's own content (the plan it proposed, the tasks it tracked, its
 * replies) clearly needs a service the user has NOT connected yet, show one
 * quiet card with a working Connect button. Minimal by design — a row, a
 * sentence, a button — matching the site's Replit-style utility surfaces.
 */

/** Every readable signal in a run's parts: intent text, plan, tasks, replies. */
function textFromParts(parts: unknown[]): string {
  const out: string[] = [];
  for (const p of parts ?? []) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    if (o.type === "text" && typeof o.text === "string") out.push(o.text);
  }
  // Plans, steps and task titles live in tool/data parts; a JSON scan catches
  // them without coupling this card to any one part shape.
  try {
    out.push(JSON.stringify(parts));
  } catch {
    /* unserializable part — the text scan above already ran */
  }
  return out.join("\n");
}

export function ConnectorSuggestionCard({
  parts,
  max = 2,
}: {
  parts?: unknown[];
  max?: number;
}) {
  const statusFn = useServerFn(getAgentConnections);
  const beginOauth = useServerFn(beginGithubOAuth);
  const [snap, setSnap] = useState<ConnectionSnapshot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    statusFn()
      .then((s) => {
        if (alive) setSnap(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [statusFn]);

  const needs = useMemo(() => {
    if (!snap) return [] as string[];
    return missingConnectors(textFromParts(parts ?? []), snap).slice(0, max);
  }, [parts, snap, max]);

  if (!snap || needs.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {needs.map((provider) => {
        const meta = CONNECTOR_META[provider];
        if (!meta) return null;
        return (
          <div
            key={provider}
            className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2"
          >
            <span className="text-base leading-none">{meta.emoji}</span>
            <p className="min-w-0 flex-1 text-[12.5px] leading-4 text-slate-600">
              Connect {meta.label} to let the agent {meta.action}.
            </p>
            {provider === "github" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  beginOauth()
                    .then((res) => {
                      if (res?.url) {
                        window.location.href = res.url;
                        return;
                      }
                      setBusy(false);
                    })
                    .catch(() => setBusy(false));
                }}
                className="shrink-0 rounded-lg bg-[#6366F1] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {busy ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : "Connect"}
              </button>
            ) : (
              <Link
                to="/agent/connectors"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#6366F1] px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition hover:opacity-90"
              >
                Connect <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
