import { hashIp, watcherDb } from "./watcher.server";

export async function blockedNetworkResponse(request: Request): Promise<Response | null> {
  // The worker runtime attaches cf metadata and supplies CF-Connecting-IP.
  if (!("cf" in request) || !request.cf) return null;
  const address = request.headers.get("CF-Connecting-IP");
  if (!address) return null;
  const host = new URL(request.url).hostname;
  if (!["blackwhole.online", "www.blackwhole.online", "app.blackwhole.online"].includes(host)) return null;
  try {
    const { data, error } = await watcherDb().from("watcher_bans")
      .select("expires_at").eq("ip_hash", hashIp(address)).maybeSingle();
    if (error) throw error;
    if (!data || (data.expires_at && Date.parse(data.expires_at) <= Date.now())) return null;
    return new Response("Access blocked by the site administrator.", {
      status: 403, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch {
    console.warn("IP block lookup unavailable");
    return null;
  }
}
