import { Globe, ExternalLink, Loader2 } from "lucide-react";
import { AdStrip } from "@/components/ads/AdStrip";

export type BrowsedPage = {
  url: string;
  title?: string | null;
  status?: number;
  screenshot?: string | null;
  text?: string;
  error?: string;
  loading?: boolean;
};

/**
 * Live browser panel — shows the real pages Superagent opened: the URL, the
 * captured screenshot and the text it actually read. Nothing here is mocked;
 * a row only appears for a page the agent really loaded.
 */
export function LiveBrowser({ pages }: { pages: BrowsedPage[] }) {
  const current = pages[pages.length - 1];

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Globe className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">Live browser</span>
        {current?.loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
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
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex items-center gap-2 border-b border-border bg-secondary/50 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">{current.url}</span>
            <a
              href={current.url}
              target="_blank"
              rel="noreferrer noopener"
              className="ml-auto text-primary"
              aria-label="Open in a new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          {current.error ? (
            <p className="p-4 text-sm text-destructive">{current.error}</p>
          ) : (
            <>
              {current.screenshot && (
                <img
                  src={current.screenshot}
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
      <AdStrip slot="4820117563" placement="panel" />
    </div>
  );
}
