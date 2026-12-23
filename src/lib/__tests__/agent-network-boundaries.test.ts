import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
const mocks = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn(), browser: vi.fn() }));
vi.mock("node:dns/promises", () => ({ lookup: mocks.lookup, default: { lookup: mocks.lookup } }));
vi.mock("node:http", () => ({ request: mocks.request, default: { request: mocks.request } }));
vi.mock("node:https", () => ({ request: mocks.request, default: { request: mocks.request } }));
vi.mock("../superagent-browser.server", () => ({ browserAct: mocks.browser }));
import { resolvePublicWebsite, safePublicFetch, browsePage } from "../web-browse.server";
import { safeAgentBrowserAct } from "../safe-agent-browser.server";
import { searchCode } from "../project-map.server";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  mocks.request.mockImplementation((_url: URL, _options: unknown, cb: (msg: unknown) => void) => {
    const msg = Object.assign(Readable.from(["<title>Public</title><p>Example</p>"]), {
      statusCode: 200,
      headers: { "content-type": "text/html" },
    });
    return {
      on: vi.fn(),
      end() {
        cb(msg);
      },
    };
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("agent network boundaries (all DNS and sockets mocked)", () => {
  it("refuses nonpublic literals, credentials, unsafe ports and mixed DNS without opening a socket", async () => {
    for (const url of [
      "http://127.0.0.1",
      "http://100.100.100.200",
      "https://[::ffff:7f00:1]",
      "https://[2002:7f00:1::]",
      "https://user:pass@example.test",
      "https://example.test:8443",
      "file:///tmp/example",
    ]) {
      await expect(safePublicFetch(url)).rejects.toThrow();
    }
    mocks.lookup.mockResolvedValue([
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ]);
    await expect(safePublicFetch("https://example.test")).rejects.toThrow("Private");
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("pins the actual connector lookup to the validated DNS address and drops credentials", async () => {
    const response = await safePublicFetch("https://example.test", {
      headers: { Authorization: "mock", Host: "127.0.0.1", Cookie: "mock", "user-agent": "agent" },
    });
    expect(response.status).toBe(200);
    const [url, options] = mocks.request.mock.calls[0]!;
    expect(url.hostname).toBe("example.test");
    expect(options.servername).toBe("example.test");
    expect(options.headers).toEqual({ "accept-encoding": "identity", "user-agent": "agent" });
    const cb = vi.fn();
    options.lookup("example.test", { all: true }, cb);
    expect(cb).toHaveBeenCalledWith(null, [{ address: "93.184.216.34", family: 4 }]);
    expect(mocks.lookup).toHaveBeenCalledTimes(1);
    await response.body?.cancel();
  });
  it("validates redirect targets before any second connection", async () => {
    mocks.request.mockImplementation((_url: URL, _options: unknown, cb: (msg: unknown) => void) => {
      const msg = Object.assign(Readable.from([]), {
        statusCode: 302,
        headers: { location: "http://127.0.0.1/internal" },
      });
      return {
        on: vi.fn(),
        end() {
          cb(msg);
        },
      };
    });
    const result = await browsePage("https://example.test");
    expect(result.error).toContain("Private");
    expect(result.screenshot).toBeNull();
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it("keeps read-only public browsing available without an external screenshot proxy", async () => {
    mocks.request.mockImplementation((_url: URL, _options: unknown, cb: (msg: unknown) => void) => {
      const msg = Object.assign(
        Readable.from([Buffer.from("<title>Public</title><p>Example</p>")]),
        { statusCode: 200, headers: { "content-type": "text/html" } },
      );
      return {
        on: vi.fn(),
        end() {
          cb(msg);
        },
      };
    });
    const page = await browsePage("https://example.test");
    expect(page.status).toBe(200);
    expect(page.text).toContain("Example");
    expect(page.screenshot).toBeNull();
  });
  it("gates all remote browser actions behind independently configured verified egress", async () => {
    vi.stubEnv("BW_BROWSER_PUBLIC_EGRESS_VERIFIED", "");
    expect((await safeAgentBrowserAct("user", "click", { element: 1 })).ok).toBe(false);
    expect(mocks.browser).not.toHaveBeenCalled();
    vi.stubEnv("BW_BROWSER_PUBLIC_EGRESS_VERIFIED", "1");
    await safeAgentBrowserAct("user", "open", { url: "http://127.0.0.1" });
    expect(mocks.browser).not.toHaveBeenCalled();
    mocks.browser.mockResolvedValue({ ok: true, summary: "mock" });
    expect((await safeAgentBrowserAct("user", "open", { url: "https://example.test" })).ok).toBe(
      true,
    );
    expect(mocks.browser).toHaveBeenCalledOnce();
  });
});
describe("bounded linear code search", () => {
  const files = [
    { path: "index.js", content: "const count = 1;\nfunction getCount() {}\nabc abc" },
  ];
  it("supports useful simple expressions and literal search", () => {
    expect(searchCode(files, "^function\\s+\\w+", true).matches).toHaveLength(1);
    expect(searchCode(files, "[a-z]+[0-9]?", true).matches).toHaveLength(3);
    expect(searchCode(files, "getCount()").matches).toHaveLength(1);
    expect(searchCode(files, "abc$", true).matches).toHaveLength(1);
  });
  it("rejects unsupported nested groups and backreferences and bounds worst-case work", () => {
    for (const pattern of ["(a+)+$", "(a|aa)+$", "a\\1", "(?=a)"])
      expect(searchCode(files, pattern, true)).toHaveProperty("error");
    const large = [{ path: "large", content: ("a".repeat(2000) + "\n").repeat(1000) }];
    const result = searchCode(large, "a*a*a*a*a*b", true);
    expect(result.matches).toHaveLength(0);
    expect(result.truncated).toBe(true);
  });
});
