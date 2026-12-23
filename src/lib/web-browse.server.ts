// Shared "real browser" tool: safely opens a public web page, extracts its readable
// text (with cookie/consent overlays stripped) and returns a full-page screenshot URL.
import { lookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, oct) => (acc << 8) + parseInt(oct, 10), 0) >>> 0;
}

function isPrivateIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  const inRange = (base: string, bits: number): boolean => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(base) & mask);
  };
  return (
    inRange("10.0.0.0", 8) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.168.0.0", 16) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) || // link-local (cloud metadata)
    inRange("0.0.0.0", 8) ||
    inRange("100.64.0.0", 10) ||
    inRange("192.0.0.0", 24) ||
    inRange("192.0.2.0", 24) ||
    inRange("192.88.99.0", 24) ||
    inRange("198.18.0.0", 15) ||
    inRange("198.51.100.0", 24) ||
    inRange("203.0.113.0", 24) ||
    inRange("224.0.0.0", 3) // multicast, reserved and broadcast
  );
}

function isPrivateIPv6(ip: string): boolean {
  let h = ip.toLowerCase();
  // Strip brackets if present (URL hostname form)
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h === "::1" || h === "::") return true;
  // Accept only global unicast IPv6; reject mapped/compatible IPv4, ULA,
  // link-local, NAT64, multicast and transition/documentation ranges.
  const first = Number.parseInt(h.split(":")[0] ?? "", 16);
  const second = Number.parseInt(h.split(":")[1] || "0", 16);
  if (!Number.isFinite(first) || (first & 0xe000) !== 0x2000) return true;
  if (first === 0x2002 || first === 0x3fff) return true;
  if (first === 0x2001 && (second < 0x0200 || second === 0x0db8)) return true;
  return false;
}

function isPrivateIP(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return isPrivateIPv4(ip);
  if (v === 6) return isPrivateIPv6(ip);
  return true; // not a valid IP literal -> fail closed
}

// Checks that do not depend on DNS: protocol, blocklisted hostnames, and
// IP-literal ranges. Shared by safeWebsiteUrl and safeWebsiteUrlForSandbox.
function checkWebsiteUrlLocal(url: URL): string {
  if (
    url.username ||
    url.password ||
    (url.port && url.port !== (url.protocol === "https:" ? "443" : "80"))
  )
    throw new Error("Only standard public websites without embedded credentials can be opened");
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only HTTP websites can be opened");
  const rawHost = url.hostname.toLowerCase();
  // Normalize bracketed IPv6 literals for the checks below
  const host = rawHost.startsWith("[") && rawHost.endsWith("]") ? rawHost.slice(1, -1) : rawHost;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".home.arpa") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host === "169.254.169.254" ||
    host === "100.100.100.200" ||
    host === "metadata.google.internal" ||
    host === "metadata.google" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error("Private and local network addresses cannot be opened");
  }
  // If the hostname is an IP literal, validate it directly against private ranges.
  if (isIP(host) && isPrivateIP(host))
    throw new Error("Private and local network addresses cannot be opened");
  return host;
}

function parseWebsiteUrl(input: string): URL {
  const raw = input.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw))
    throw new Error("Only HTTP websites can be opened");
  return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
}

/** Resolve and validate every DNS record, then keep that exact address. */
export async function resolvePublicWebsite(
  input: string,
): Promise<{ url: URL; host: string; address: string; family: 4 | 6 }> {
  const url = parseWebsiteUrl(input);
  const host = checkWebsiteUrlLocal(url);
  const literal = isIP(host);
  if (literal === 4 || literal === 6) return { url, host, address: host, family: literal };
  let addresses: { address: string; family: number }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve hostname");
  }
  if (!addresses.length || addresses.some((a) => isPrivateIP(a.address)))
    throw new Error("Private and local network addresses cannot be opened");
  const picked = addresses.find((a) => a.family === 4) ?? addresses[0]!;
  if (picked.family !== 4 && picked.family !== 6) throw new Error("Could not resolve hostname");
  return { url, host, address: picked.address, family: picked.family };
}

export async function safeWebsiteUrl(input: string): Promise<URL> {
  return (await resolvePublicWebsite(input)).url;
}

/**
 * Restricted HTTP transport. The TCP socket uses the exact validated address
 * (not another DNS lookup); TLS still validates the original hostname. Native
 * request never follows redirects, and caller headers cannot override Host,
 * credentials, proxies, or the destination.
 */
export async function safePublicFetch(
  input: string,
  options: {
    signal?: AbortSignal;
    headers?: Record<string, string>;
    method?: "GET" | "HEAD";
    redirect?: "manual";
    maxBytes?: number;
  } = {},
): Promise<Response> {
  const { url, host, address, family } = await resolvePublicWebsite(input);
  if (options.signal?.aborted) throw options.signal.reason;
  const pinnedLookup = ((
    _hostname: string,
    lookupOptions: { all?: boolean },
    callback: (...args: unknown[]) => void,
  ) => {
    if (lookupOptions?.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  }) as LookupFunction;
  const headers: Record<string, string> = { "accept-encoding": "identity" };
  for (const [key, value] of Object.entries(options.headers ?? {})) {
    if (["user-agent", "accept", "accept-language", "dnt"].includes(key.toLowerCase()))
      headers[key] = value;
  }
  return new Promise<Response>((resolve, reject) => {
    const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(
      url,
      {
        method: options.method ?? "GET",
        headers,
        lookup: pinnedLookup,
        family,
        agent: false,
        signal: options.signal ?? AbortSignal.timeout(12_000),
        ...(url.protocol === "https:" && !isIP(host) ? { servername: host } : {}),
      },
      (message) => {
        try {
          const resultHeaders = new Headers();
          for (const [name, raw] of Object.entries(message.headers)) {
            if (typeof raw === "string") resultHeaders.append(name, raw);
            else if (Array.isArray(raw)) raw.forEach((v) => resultHeaders.append(name, v));
          }
          const status = message.statusCode ?? 502;
          const noBody = options.method === "HEAD" || [204, 205, 304].includes(status);
          if (noBody) message.resume();
          const rawBody = noBody
            ? null
            : (Readable.toWeb(message) as unknown as ReadableStream<Uint8Array>);
          let total = 0;
          const cap = Math.min(options.maxBytes ?? 3_000_000, 10 * 1024 * 1024);
          const body =
            rawBody?.pipeThrough(
              new TransformStream<Uint8Array, Uint8Array>({
                transform(chunk, controller) {
                  total += chunk.byteLength;
                  if (total > cap) throw new Error("Public response exceeded size limit");
                  controller.enqueue(chunk);
                },
              }),
            ) ?? null;
          resolve(new Response(body, { status, headers: resultHeaders }));
        } catch (e) {
          message.destroy();
          reject(e);
        }
      },
    );
    request.on("error", reject);
    request.on("upgrade", (_message, socket) => {
      socket.destroy();
      reject(new Error("Unexpected protocol upgrade"));
    });
    request.end();
  });
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0,
    result = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBytes - bytes;
      result += decoder.decode(value.subarray(0, remaining), { stream: true });
      bytes += value.byteLength;
      if (bytes >= maxBytes) {
        await reader.cancel();
        break;
      }
    }
    return result + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

// Guard variant for sandboxed browsers (E2B): the sandbox resolves DNS on its
// own network, so the edge runtime's DNS answers say nothing about what the
// sandbox will connect to — and the edge resolver demonstrably misresolves
// some public hosts (en.wikipedia.org) to private-range answers, blocking
// them everywhere. The edge server never connects to the target in this path;
// it only talks to the sandbox host. Hostname/IP-literal checks still apply,
// so genuinely private targets stay refused.
export function safeWebsiteUrlForSandbox(input: string): URL {
  const url = parseWebsiteUrl(input);
  checkWebsiteUrlLocal(url);
  return url;
}

export function readablePageText(html: string): {
  title: string;
  text: string;
  consentDetected: boolean;
} {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  const consentDetected = /cookie|consent|privacy preferences|accept all/i.test(html);
  const withoutOverlays = html
    .replace(
      /<(?:dialog|aside)[^>]*(?:cookie|consent|privacy)[^>]*>[\s\S]*?<\/(?:dialog|aside)>/gi,
      " ",
    )
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  return {
    title,
    consentDetected,
    text: withoutOverlays
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000),
  };
}

export async function browsePage(url: string) {
  let target = "";
  let title = "";
  let text = "";
  let status = 0;
  let consentDetected = false;
  let error: string | undefined;
  try {
    target = (await safeWebsiteUrl(url)).toString();
    // Manual redirect handling: each hop is validated by safeWebsiteUrl so a
    // redirect to a private/internal address cannot bypass the SSRF check.
    let current = target;
    let res: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      const r = await safePublicFetch(current, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; WarpAgent/1.0; +https://blackwhole.online)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "en-US,en;q=0.9",
          DNT: "1",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
      });
      const location = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && location) {
        await r.body?.cancel().catch(() => null);
        current = (await safeWebsiteUrl(new URL(location, current).toString())).toString();
        target = current;
        continue;
      }
      res = r;
      break;
    }
    if (!res) throw new Error("Too many redirects");
    status = res.status;
    if (!res.ok) throw new Error(`Website returned HTTP ${res.status}`);
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("The URL did not return a web page");
    }
    const parsed = readablePageText(await readBoundedText(res, 3_000_000));
    title = parsed.title;
    text = parsed.text;
    consentDetected = parsed.consentDetected;
  } catch (e) {
    error =
      e instanceof DOMException && e.name === "TimeoutError"
        ? "The website took longer than 12 seconds to respond"
        : e instanceof Error
          ? e.message
          : "Could not open the page";
  }

  // Do not send caller-selected URLs to an unverified external screenshot proxy.
  const screenshot = null;

  return {
    url: target || url,
    status,
    title,
    screenshot,
    error,
    text,
    consentDetected,
    summary: error
      ? `Could not open ${target || url}: ${error}`
      : `Opened ${target} (HTTP ${status}) — "${title || "untitled"}".`,
    instructions:
      "When screenshot is present, embed it in your reply as markdown using the screenshot field, then summarise what the page actually contains.",
  };
}
