/** Public reports must never persist or email caller-controlled diagnostic text. */
export function publicErrorSummary(rawMessage: string, rawPageUrl: string) {
  let pathname: string;
  try {
    const url = new URL(rawPageUrl);
    if (
      url.protocol !== "https:" ||
      !["blackwhole.online", "www.blackwhole.online"].includes(url.hostname)
    )
      return null;
    pathname = url.pathname;
  } catch {
    return null;
  }

  // Authentication URLs, query strings, fragments and arbitrary slugs may contain credentials.
  const first = pathname.split("/")[1];
  if (["auth", "login", "signup", "reset-password", "verify", "api"].includes(first)) return null;
  const route = [
    "dashboard",
    "workspace",
    "agent",
    "docs",
    "pricing",
    "blog",
    "settings",
    "examples",
  ].includes(first)
    ? "/" + first
    : pathname === "/"
      ? "/"
      : "/other";
  const kind = "untrusted-client";
  const message = /TypeError/i.test(rawMessage)
    ? "Client type error"
    : /RangeError/i.test(rawMessage)
      ? "Client range error"
      : /SyntaxError/i.test(rawMessage)
        ? "Client syntax error"
        : /ReferenceError/i.test(rawMessage)
          ? "Client reference error"
          : "Client error";
  return { kind, message, path: route, pageUrl: "https://blackwhole.online" + route };
}
