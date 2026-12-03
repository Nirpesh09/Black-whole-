import { useState as useReactState } from "react";
import { Globe, ExternalLink, Hand, Play } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { AdStrip } from "@/components/ads/AdStrip";
import { Button } from "@/components/ui/button";
import { safeHref, safeHttpUrl, safeImageSrc } from "@/lib/html-sanitize";
import {
  takeBrowserControl,
  releaseBrowserControl,
} from "@/lib/superagent-browser.functions";

export type BrowsedPage = {
  url: string;
  title?: string | null;
  status?: number;
  screenshot?: string | null;
  /** HyperBrowser live view URL — the actual live browser, watchable and drivable. */
  liveUrl?: string | null;
  text?: string;
  error?: string;
  loading?: boolean;
};

/**
 * Live browser panel — shows the real pages Superagent opened.
 *
 * Two views:
 * - Live: the actual HyperBrowser session, streaming live. The user can watch
 *   the agent work and hit "Take control" to drive the browser themselves;
 *   while they hold control the agent waits politely.
 * - Snapshots: captured screenshots + the text the agent read.
 *
 * Nothing here is mocked; a row only appears for a page the agent really loaded.
 */
export function LiveBrowser({ pages }: { pages: BrowsedPage[] }) {
  const current = pages[pages.length - 1];
  const [view, setView] = useReactState<"live" | "shots">("live");
  const [takeover, setTakeover] = useReactState(false);
  const [takeoverBusy, setTakeoverBusy] = useReactState(false);

  // All three URLs come from pages the agent visited, so they are
  // attacker-influenced: the live-view URL must be an absolute http(s) URL
  // (the HyperBrowser session URL), the page link must be a safe href, and
  // the screenshot must be an https/data:image source. Anything else renders
  // as plain text or not at all instead of becoming a live frame or link.
  const liveUrl = safeHttpUrl(current?.liveUrl ?? null);
  const pageHref = safeHref(current?.url ?? null);
  const screenshotSrc = safeImageSrc(current?.screenshot ?? null);

  async function onTakeControl() {
    setTakeoverBusy(true);
    try {
      await takeBrowserControl({});
      setTakeover(true);
    } finally {
      setTakeoverBusy(false);
    }
  }

  async function onReleaseControl() {
    setTakeoverBusy(true);
    try {
      await releaseBrowserControl({});
      setTakeover(false);
    } finally {
      setTakeoverBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Globe className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">Live browser</span>
        {current?.loading && <Spinner className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        {liveUrl && (
          <div className="ml-2 flex rounded-full border border-border p-0.5 text-[11px]">
            <button
              onClick={() => setView("live")}
              className={`rounded-full px-2 py-0.5 ${view === "live" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Live
            </button>
            <button
              onClick={() => setView("shots")}
              className={`rounded-full px-2 py-0.5 ${view === "shots" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              Snapshots
            </button>
          </div>
        )}
        <span className="ml-auto text-[11px] text-muted-foreground">
          {pages.length} page{pages.length === 1 ? "" : "s"} opened
        </span>
      </div>

      {!current ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <Globe className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">
            When Superagent opens a page, you will see exactly what it sees here.
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-border bg-secondary/50 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">{current.url}</span>
            {pageHref ? (
              <a
                href={pageHref}
                target="_blank"
                rel="noreferrer noopener"
                className="ml-auto text-primary"
                aria-label="Open in a new tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>

          {view === "live" && liveUrl ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 px-3 py-2">
                {takeover ? (
                  <>
                    <span className="text-xs font-medium text-amber-500">
                      You have control — drive the browser below.
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto h-7 text-xs"
                      disabled={takeoverBusy}
                      onClick={onReleaseControl}
                    >
                      <Play className="mr-1 h-3 w-3" /> Release to agent
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-muted-foreground">
                      Watching the agent live.
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto h-7 text-xs"
                      disabled={takeoverBusy}
                      onClick={onTakeControl}
                    >
                      <Hand className="mr-1 h-3 w-3" /> Take control
                    </Button>
                  </>
                )}
              </div>
              <iframe
                src={liveUrl}
                title={`Live browser: ${current.title ?? current.url}`}
                className="min-h-0 w-full flex-1 border-0"
                allow="clipboard-read; clipboard-write"
              />
              <p className="px-3 py-1.5 text-[11px] text-muted-foreground">
                {takeover
                  ? "Click, scroll and type directly in the browser. The agent waits until you release."
                  : "This is the real browser the agent is driving, streamed live."}
              </p>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              {current.error ? (
                <p className="p-4 text-sm text-destructive">{current.error}</p>
              ) : (
                <>
                  {screenshotSrc && (
                    <img
                      src={screenshotSrc}
                      alt={current.title ?? current.url}
                      className="w-full border-b border-border"
                      loading="lazy"
                    />
                  )}
                  <div className="space-y-2 p-3">
                    {current.title && (
                      <h3 className="text-sm font-semibold text-foreground">{current.title}</h3>
                    )}
                    {current.text && (
                      <p className="whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                        {current.text.slice(0, 2500)}
                      </p>
                    )}
                  </div>
                </>
              )}
              {pages.length > 1 && (
                <div className="border-t border-border p-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Earlier pages
                  </p>
                  <ul className="space-y-1">
                    {pages
                      .slice(0, -1)
                      .reverse()
                      .map((page, index) => (
                        <li key={`${page.url}-${index}`} className="truncate text-xs">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="text-primary hover:underline"
                          >
                            {page.title || page.url}
                          </a>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      <AdStrip slot="4820117563" placement="panel" />
    </div>
  );
}
