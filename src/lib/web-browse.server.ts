// Shared "real browser" tool: safely opens a public web page, extracts its readable
// text (with cookie/consent overlays stripped) and returns a full-page screenshot URL.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, oct) => (acc << 8) + parseInt(oct, 10), 0) >>> 0;
}

function isPrivateIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  const inRange = (base: string, bits: number): boolean => {
    const mask = bits === 0 ? 0 : ((0xffffffff << (32 - bits)) >>> 0);
    return (n & mask) === (ipv4ToInt(base) & mask);
  };
  return (
    inRange("10.0.0.0", 8) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.168.0.0", 16) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) || // link-local (cloud metadata)
    inRange("0.0.0.0", 8) // "this network"
  );
}

function isPrivateIPv6(ip: string): boolean {
  let h = ip.toLowerCase();
  // Strip brackets if present (URL hostname form)
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (h === "::1" || h === "::") return true;
  // IPv4-mapped IPv6, e.g. ::ffff:127.0.0.1 — check the embedded IPv4
  const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  // First hextet determines well-known ranges
  const firstHextet = h.split(":")[0] ?? "";
  const firstVal = parseInt(firstHextet, 16);
  if (Number.isNaN(firstVal)) return true; // unparseable -> fail closed
  if ((firstVal & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstVal & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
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
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only HTTP websites can be opened");
  const rawHost = url.hostname.toLowerCase();
  // Normalize bracketed IPv6 literals for the checks below
  const host =
    rawHost.startsWith("[") && rawHost.endsWith("]") ? rawHost.slice(1, -1) : rawHost;
  if (
    host === "localhost" ||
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

export async function safeWebsiteUrl(input: string): Promise<URL> {
  const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  const host = checkWebsiteUrlLocal(url);
  // An IP literal that passed the local checks is already proven safe.
  if (isIP(host)) return url;
  // Resolve the hostname and reject if ANY resolved address is private.
  // Fail closed on DNS errors: an unresolvable host cannot be proven safe.
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new Error("Could not resolve hostname");
  }
  for (const a of addresses) {
    if (isPrivateIP(a.address)) {
      throw new Error("Private and local network addresses cannot be opened");
    }
  }
  return url;
}

// Guard variant for sandboxed browsers (E2B): the sandbox resolves DNS on its
// own network, so the edge runtime's DNS answers say nothing about what the
// sandbox will connect to — and the edge resolver demonstrably misresolves
// some public hosts (en.wikipedia.org) to private-range answers, blocking
// them everywhere. The edge server never connects to the target in this path;
// it only talks to the sandbox host. Hostname/IP-literal checks still apply,
// so genuinely private targets stay refused.
export function safeWebsiteUrlForSandbox(input: string): URL {
  const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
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
      const r = await fetch(current, {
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
        await r.arrayBuffer().catch(() => null); // drain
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
    const parsed = readablePageText((await res.text()).slice(0, 3_000_000));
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

  const screenshot = target
    ? `https://image.thum.io/get/fullpage/noanimate/wait/3/width/1280/${target}`
    : null;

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
