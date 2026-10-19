// Shared "real browser" tool: safely opens a public web page, extracts its readable
// text (with cookie/consent overlays stripped) and returns a full-page screenshot URL.

export function safeWebsiteUrl(input: string): URL {
  const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only HTTP websites can be opened");
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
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
    target = safeWebsiteUrl(url).toString();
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
        current = safeWebsiteUrl(new URL(location, current).toString()).toString();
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
