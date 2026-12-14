import { createHmac, timingSafeEqual } from "node:crypto";

const qaHost = "blackwhole-app.parulnirpesh.workers.dev";
const unlockPath = "/__blackwhole-qa/unlock";
const cookie = "__Host-blackwhole_qa";
const ttlSeconds = 900;

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

function equal(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function signature(token, expires) {
  return createHmac("sha256", token)
    .update(`blackwhole-private-qa-v1:${expires}`)
    .digest("base64url");
}

function authorized(request, token, now) {
  const candidate = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookie}=`))
    ?.slice(cookie.length + 1);
  const match = candidate?.match(/^(\d{10})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;
  const expires = Number(match[1]);
  return expires > now && expires <= now + ttlSeconds && equal(match[2], signature(token, expires));
}

function gatePage() {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Private Black Whole test</title><h1>Private Black Whole test</h1><form method="post" action="${unlockPath}"><label>Test access key <input name="key" type="password" required autocomplete="off" maxlength="128"></label><button>Continue</button></form></html>`,
    {
      status: 401,
      headers: {
        ...privateHeaders,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

export async function privateQaGate(request, env, upstream, now = Math.floor(Date.now() / 1000)) {
  const url = new URL(request.url);
  if (url.hostname !== qaHost || url.protocol !== "https:")
    return new Response("Not found", { status: 404, headers: privateHeaders });
  const token = env.BW_PRIVATE_QA_TOKEN ?? "";
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(token))
    return new Response("Not found", { status: 404, headers: privateHeaders });

  if (url.pathname === unlockPath && request.method === "POST") {
    const length = Number(request.headers.get("Content-Length"));
    if (
      request.headers.get("Origin") !== url.origin ||
      !/^application\/x-www-form-urlencoded(?:;|$)/i.test(
        request.headers.get("Content-Type") ?? "",
      ) ||
      !Number.isFinite(length) ||
      length < 1 ||
      length > 512
    )
      return gatePage();
    const submitted = new URLSearchParams(await request.text()).get("key") ?? "";
    if (!equal(submitted, token)) return gatePage();
    const expires = now + ttlSeconds;
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/auth",
        "Set-Cookie": `${cookie}=${expires}.${signature(token, expires)}; Path=/; Max-Age=${ttlSeconds}; Secure; HttpOnly; SameSite=Strict`,
      },
    });
  }

  if (!authorized(request, token, now)) return gatePage();
  const response = await upstream();
  // Stop shared caches from serving authenticated preview responses.
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
