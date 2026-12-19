import { useServerFn } from "@tanstack/react-start";
import { useState as useReactState, useRef, useEffect } from "react";
import { Globe, ExternalLink, Hand, Play } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { AdStrip } from "@/components/ads/AdStrip";
import { Button } from "@/components/ui/button";
import { safeHref, safeImageSrc } from "@/lib/html-sanitize";
import {
  startBrowserComputer,
  controlBrowserComputer,
  controlSandboxComputer,
  type ComputerInput,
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
  const start = useServerFn(startBrowserComputer);
  const control = useServerFn(controlBrowserComputer);
  const sandbox = useServerFn(controlSandboxComputer);
  const [typed, setTyped] = useReactState("");
  const [session, setSession] = useReactState<Awaited<ReturnType<typeof start>>>();
  const [error, setError] = useReactState("");
  const [view, setView] = useReactState<"live" | "shots">("live");
  const [takeoverBusy, setBusy] = useReactState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const current =
    pages[pages.length - 1] ?? (session ? ({ url: "Cloud browser" } as BrowsedPage) : undefined);
  const takeover = session?.takeover;
  const liveUrl = session?.liveUrl;
  const pageHref = safeHref(current?.url ?? null);
  const screenshotSrc = safeImageSrc(current?.screenshot ?? null);

  const pending = useRef(false);
  const afterRefresh = useRef<(() => void) | null>(null);
  const remote = session?.driver === "sandbox";
  // Poll only an open, visible panel. Never replay an input after failure.
  useEffect(() => {
    if (!remote || view !== "live" || error || takeoverBusy) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !pending.current) void change({ op: "view" });
    }, 2500);
    return () => window.clearInterval(timer);
  });

  async function change(action: "start" | "take" | "release" | "stop" | ComputerInput) {
    if (pending.current) {
      if (
        !takeoverBusy &&
        !afterRefresh.current &&
        (typeof action === "string" || action.op !== "view")
      ) {
        afterRefresh.current = () => void change(action);
      }
      return;
    }
    pending.current = true;
    const interactive = typeof action === "string" || action.op !== "view";
    if (interactive) setBusy(true);
    setError("");
    try {
      const currentSession = action === "start" || !session ? await start() : session;
      if (action === "start" || !session) {
        setSession(currentSession);
        setView("live");
        setTyped("");
      }
      if (action === "start") return;
      const sessionId = currentSession.sessionId;
      if (currentSession.driver === "sandbox") {
        const input = typeof action === "string" ? { op: action } : action;
        const next = await sandbox({ data: { sessionId, input } });
        setSession(
          action === "stop"
            ? undefined
            : { ...currentSession, ...next, frame: next.frame ?? currentSession.frame },
        );
        if (input.op === "text") setTyped("");
      } else if (typeof action === "string") {
        const { takeover } = await control({ data: { sessionId, action } });
        setSession(action === "stop" ? undefined : { ...currentSession, takeover });
        if (takeover) requestAnimationFrame(() => frame.current?.focus());
      }
      if (action === "release" || action === "stop") setTyped("");
      if (action === "take") setView("live");
    } catch (e) {
      afterRefresh.current = null;
      setError(e instanceof Error ? e.message : "Computer unavailable. Reconnect and retry.");
    } finally {
      pending.current = false;
      const next = afterRefresh.current;
      afterRefresh.current = null;
      next?.();
      if (interactive) setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Globe className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">Live browser</span>
        {current?.loading && <Spinner className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        {session && (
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

      <div className="flex items-center flex-wrap gap-2 border-b border-border px-3 py-2">
        <Button
          size="sm"
          disabled={takeoverBusy}
          onClick={() => change(takeover ? "release" : "take")}
        >
          {takeover ? (
            <>
              <Play />
              Release to agent
            </>
          ) : (
            <>
              <Hand />
              Take control
            </>
          )}
        </Button>
        <Button size="sm" variant="outline" disabled={takeoverBusy} onClick={() => change("start")}>
          {takeoverBusy ? "Connecting…" : session ? "Reconnect" : "Start or join computer"}
        </Button>
        {session && (
          <Button size="sm" variant="ghost" disabled={takeoverBusy} onClick={() => change("stop")}>
            End session
          </Button>
        )}
        {session && (
          <span role="status" className="text-xs text-muted-foreground">
            {takeover
              ? "You have control. The agent waits for release."
              : remote
                ? "Browser snapshots refresh every few seconds."
                : "Watching live."}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {!current ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <Globe className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">
            Take control to type or complete a human check. Release it when you’re done.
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

          {view === "live" && remote ? (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto p-2">
              {session.frame && (
                <img
                  alt="Current browser viewport"
                  className="w-full shrink-0 rounded border border-border"
                  src={session.frame}
                  style={{ cursor: takeover ? "crosshair" : "default" }}
                  onClick={(event) => {
                    if (!takeover) return;
                    const box = event.currentTarget.getBoundingClientRect();
                    void change({
                      op: "click",
                      x: Math.min(
                        1279,
                        Math.floor((1280 * (event.clientX - box.left)) / box.width),
                      ),
                      y: Math.min(859, Math.floor((860 * (event.clientY - box.top)) / box.height)),
                    });
                  }}
                />
              )}
              {takeover && (
                <>
                  <p className="text-xs">
                    Tap a field in the browser, then send text. Use Tab to move focus.
                  </p>
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (typed) void change({ op: "text", text: typed });
                    }}
                  >
                    <input
                      className="min-w-0 flex-1 rounded border bg-background px-2 text-foreground"
                      aria-label="Remote keyboard"
                      autoComplete="off"
                      maxLength={1200}
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      disabled={takeoverBusy}
                    />
                    <Button size="sm" disabled={!typed || takeoverBusy}>
                      Send text
                    </Button>
                  </form>
                  <div className="flex flex-wrap gap-1">
                    {(["Tab", "Shift+Tab", "Enter", "Backspace", "Escape"] as const).map((key) => (
                      <Button
                        key={key}
                        size="sm"
                        variant="outline"
                        disabled={takeoverBusy}
                        onClick={() => change({ op: "key", key })}
                      >
                        {key}
                      </Button>
                    ))}
                    {[-540, 540].map((dy) => (
                      <Button
                        key={dy}
                        size="sm"
                        variant="outline"
                        disabled={takeoverBusy}
                        onClick={() => change({ op: "scroll", dy })}
                      >
                        {dy < 0 ? "Scroll up" : "Scroll down"}
                      </Button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : view === "live" && liveUrl ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <iframe
                ref={frame}
                tabIndex={takeover ? 0 : -1}
                style={{ pointerEvents: takeover ? "auto" : "none" }}
                referrerPolicy="no-referrer"
                src={liveUrl}
                title={`Live browser: ${current.title ?? current.url}`}
                className="min-h-0 w-full flex-1 border-0"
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
                            href={safeHref(page.url) ?? undefined}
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
