const pagePaths = new Set(["/", "/about", "/auth", "/docs", "/pricing"]);

export function startRequestWatch(request: Request, env: unknown) {
  const settings = env as Record<string, unknown> | null | undefined;
  if (settings?.BLACK_WHOLE_REQUEST_WATCH !== "1") return;
  const url = new URL(request.url);
  if (url.hostname !== "blackwhole.online") return;

  const started = performance.now();
  const route = pagePaths.has(url.pathname)
    ? url.pathname
    : url.pathname.startsWith("/api/")
      ? "api"
      : url.pathname.startsWith("/assets/")
        ? "asset"
        : "other";

  return (status: number) => {
    console.info(JSON.stringify({
      event: "black_whole_request",
      route,
      status,
      durationMs: Math.round(performance.now() - started),
    }));
  };
}
