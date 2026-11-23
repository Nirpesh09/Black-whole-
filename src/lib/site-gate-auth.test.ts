import { afterAll, beforeEach, expect, mock, test } from "bun:test";
import { createHmac } from "node:crypto";

let request = new Request("https://blackwhole.online/auth");
let cookieOptions: Record<string, unknown> | undefined;
mock.module("@tanstack/react-start/server", () => ({
  getRequest: () => request,
  setCookie: (_name: string, _value: string, options: Record<string, unknown>) => { cookieOptions = options; },
}));

const previous = { secret: process.env["TURNSTILE_SECRET_KEY"], gate: process.env["SITE_GATE_SECRET"], node: process.env["NODE_ENV"] };
const originalFetch = globalThis.fetch;
process.env["SITE_GATE_SECRET"] = "isolated-test-signing-key-not-a-production-credential";
process.env["TURNSTILE_SECRET_KEY"] = "isolated-test-challenge-secret";
process.env["NODE_ENV"] = "production";
const { verifyAuthChallenge, markVerifiedSession } = await import("./site-gate.server");

function stamp(timestamp: number) {
  const secret = process.env["SITE_GATE_SECRET"];
  if (!secret) throw new Error("Missing test signing key");
  return `${timestamp}.${createHmac("sha256", secret).update(`verified.${timestamp}`).digest("hex")}`;
}
beforeEach(() => {
  request = new Request("https://blackwhole.online/auth");
  cookieOptions = undefined;
  globalThis.fetch = mock(async () => Response.json({ success: false })) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of [["SITE_GATE_SECRET", previous.gate], ["TURNSTILE_SECRET_KEY", previous.secret], ["NODE_ENV", previous.node]] as const) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});
test("a valid 12-hour server stamp allows email auth without reusing a challenge token", async () => {
  request = new Request(request.url, { headers: { cookie: `bh_verified=${stamp(Date.now())}` } });
  expect(await verifyAuthChallenge("")).toBe(true);
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
test("forged verification cannot bypass email authentication's human check", async () => {
  request = new Request(request.url, { headers: { cookie: `bh_verified=${Date.now()}.forged` } });
  expect(await verifyAuthChallenge("")).toBe(false);
});
test("expired 12-hour verification requires a new challenge", async () => {
  request = new Request(request.url, { headers: { cookie: `bh_verified=${stamp(Date.now() - 12 * 60 * 60 * 1000 - 1)}` } });
  expect(await verifyAuthChallenge("")).toBe(false);
});
test("new visitors still require a successfully verified token", async () => {
  globalThis.fetch = mock(async () => Response.json({ success: true })) as typeof fetch;
  expect(await verifyAuthChallenge("test-only-token")).toBe(true);
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(cookieOptions?.["secure"]).toBe(true);
});
test("preview verification cookies are host-only even in production mode", () => {
  request = new Request("https://preview.example.lovable.app/auth");
  markVerifiedSession();
  expect(cookieOptions?.["domain"]).toBeUndefined();
});
test("custom app subdomains share verification only on the intended domain", () => {
  request = new Request("https://app.blackwhole.online/auth");
  markVerifiedSession();
  expect(cookieOptions?.["domain"]).toBe(".blackwhole.online");
});