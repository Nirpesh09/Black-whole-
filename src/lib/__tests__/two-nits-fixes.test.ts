// Two-nits fixes (2026-12-07): the diag flag surviving navigation, and the
// preview refreshing when the same file is rewritten in chunks.
// NIT 1 — diag flag: the URL-only chain is fragile (the 2026-12-07 Max live
// test opened https://blackwhole.online/?diag=1 and the workspace URL still
// came back `?fresh=true` with no diag param, even though every navigation
// in the chain carries it). The flag is now also remembered in
// sessionStorage for the tab, and every carry point reads URL-then-session.
// NIT 2 — preview: the poll diffed file PATHS only, so a run rewriting the
// same file (index.html in chunks) refreshed the preview exactly once —
// for the first chunk, a bare shell that renders blank white. The drain
// now bumps a write counter on every write; the client diffs it too.

import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  DIAG_SESSION_KEY,
  diagCarryValue,
  diagSearchValue,
  diagValidatedValue,
  hasDiagFlag,
  readDiagFlag,
  rememberDiagFlag,
} from "@/lib/diag-flag";
import { filesVersionChanged, newlyTouchedFiles } from "@/lib/agent-message-parts";

// In-memory sessionStorage stand-in for the node test environment (which
// has no sessionStorage). Installed per test so the session-backed helpers
// can be exercised; removed afterwards so other suites see a bare env.
function installSessionStorageStub() {
  const store = new Map<string, string>();
  const stub = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = stub;
  return store;
}

function removeSessionStorageStub() {
  delete (globalThis as unknown as { sessionStorage?: unknown }).sessionStorage;
}

describe("NIT 1 — diag flag, URL helpers unchanged", () => {
  it("hasDiagFlag still accepts 1 and true, rejects the rest", () => {
    expect(hasDiagFlag("?diag=1")).toBe(true);
    expect(hasDiagFlag("?diag=true")).toBe(true);
    expect(hasDiagFlag("?diag=TRUE")).toBe(true);
    expect(hasDiagFlag("?diag=0")).toBe(false);
    expect(hasDiagFlag("?diag=false")).toBe(false);
    expect(hasDiagFlag("")).toBe(false);
    expect(hasDiagFlag("?fresh=true")).toBe(false);
  });

  it("diagSearchValue and diagValidatedValue still never return false", () => {
    expect(diagSearchValue("?diag=1")).toBe(true);
    expect(diagSearchValue("")).toBeUndefined();
    expect(diagValidatedValue(true)).toBe(true);
    expect(diagValidatedValue("1")).toBe(true);
    expect(diagValidatedValue("true")).toBe(true);
    expect(diagValidatedValue(false)).toBeUndefined();
    expect(diagValidatedValue("0")).toBeUndefined();
    expect(diagValidatedValue(undefined)).toBeUndefined();
  });
});

describe("NIT 1 — diag flag, session-backed carry", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installSessionStorageStub();
  });
  afterEach(() => {
    removeSessionStorageStub();
  });

  it("rememberDiagFlag stores the flag when the URL asks for it", () => {
    rememberDiagFlag("?diag=1");
    expect(store.get(DIAG_SESSION_KEY)).toBe("1");
  });

  it("rememberDiagFlag stores nothing when the URL does not ask", () => {
    rememberDiagFlag("?fresh=true");
    expect(store.has(DIAG_SESSION_KEY)).toBe(false);
  });

  it("readDiagFlag is true from the URL even with an empty session", () => {
    expect(readDiagFlag("?diag=true")).toBe(true);
  });

  it("readDiagFlag is true from the session when the URL lost the flag", () => {
    rememberDiagFlag("?diag=1");
    // The dashboard URL no longer carries it — the exact 2026-12-07
    // observation — but the run must still get diagnostics.
    expect(readDiagFlag("")).toBe(true);
    expect(readDiagFlag("?fresh=true")).toBe(true);
  });

  it("readDiagFlag is false when neither the URL nor the session has it", () => {
    expect(readDiagFlag("")).toBe(false);
    expect(readDiagFlag("?fresh=true")).toBe(false);
  });

  it("diagCarryValue carries true from the session when the URL is bare", () => {
    rememberDiagFlag("?diag=1");
    expect(diagCarryValue("")).toBe(true);
    expect(diagCarryValue("?fresh=true")).toBe(true);
  });

  it("diagCarryValue is undefined when diagnostics were never asked for", () => {
    expect(diagCarryValue("")).toBeUndefined();
    expect(diagCarryValue("?fresh=true")).toBeUndefined();
  });

  it("the full chain: ?diag=1 remembered, later navigations keep it", () => {
    // Home page loads with ?diag=1 (root shell captures it).
    rememberDiagFlag("?diag=1");
    // Home -> dashboard navigate reads the carry value (URL may already
    // be bare by then) and writes ?diag=true into the dashboard URL.
    expect(diagCarryValue("")).toBe(true);
    // Dashboard -> workspace navigate does the same.
    expect(diagCarryValue("?fresh=true")).toBe(true);
    // BuildChat's run body reads the flag (URL or session).
    expect(readDiagFlag("?fresh=true")).toBe(true);
  });

  it("rememberDiagFlag never throws when storage is unavailable", () => {
    (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    };
    expect(() => rememberDiagFlag("?diag=1")).not.toThrow();
    // And the read falls back to the URL instead of throwing.
    expect(readDiagFlag("?diag=1")).toBe(true);
  });

  it("readDiagFlag never throws when storage reads fail", () => {
    (globalThis as unknown as { sessionStorage: unknown }).sessionStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    };
    expect(() => readDiagFlag("")).not.toThrow();
    expect(readDiagFlag("")).toBe(false);
    expect(readDiagFlag("?diag=1")).toBe(true);
  });
});

describe("NIT 1 — diag flag, no sessionStorage at all", () => {
  afterEach(() => {
    removeSessionStorageStub();
  });

  it("falls back to the URL alone and never throws", () => {
    removeSessionStorageStub();
    expect(readDiagFlag("?diag=1")).toBe(true);
    expect(readDiagFlag("")).toBe(false);
    expect(diagCarryValue("?diag=true")).toBe(true);
    expect(diagCarryValue("")).toBeUndefined();
    expect(() => rememberDiagFlag("?diag=1")).not.toThrow();
  });
});

describe("NIT 2 — filesVersionChanged", () => {
  it("fires on the first write (no baseline, counter past zero)", () => {
    expect(filesVersionChanged(undefined, 1)).toBe(true);
    expect(filesVersionChanged(null, 3)).toBe(true);
  });

  it("does not fire when nothing was ever written", () => {
    expect(filesVersionChanged(undefined, 0)).toBe(false);
    expect(filesVersionChanged(0, 0)).toBe(false);
  });

  it("fires on every forward move", () => {
    expect(filesVersionChanged(0, 1)).toBe(true);
    expect(filesVersionChanged(1, 2)).toBe(true);
    expect(filesVersionChanged(2, 5)).toBe(true);
  });

  it("does not fire on the same value or a stale/older value", () => {
    expect(filesVersionChanged(2, 2)).toBe(false);
    expect(filesVersionChanged(3, 2)).toBe(false);
    expect(filesVersionChanged(5, 1)).toBe(false);
  });

  it("ignores a non-numeric counter", () => {
    expect(filesVersionChanged(1, "2")).toBe(false);
    expect(filesVersionChanged(1, NaN)).toBe(false);
    expect(filesVersionChanged(1, undefined)).toBe(false);
    expect(filesVersionChanged(1, null)).toBe(false);
  });
});

describe("NIT 2 — the chunked single-file rewrite", () => {
  it("newlyTouchedFiles alone never fires after the first chunk (the gap)", () => {
    // The 2026-12-07 run wrote only index.html, in chunks. The path set
    // never grows after the first write, so the old path-only diff is
    // silent for every later chunk — the preview stays at the first chunk.
    expect(newlyTouchedFiles([], ["index.html"])).toEqual(["index.html"]);
    expect(newlyTouchedFiles(["index.html"], ["index.html"])).toEqual([]);
    expect(newlyTouchedFiles(["index.html"], ["index.html"])).toEqual([]);
  });

  it("the version counter fires on every chunk of the same file", () => {
    // Simulate pollOnce across the run's four index.html writes: the
    // drain bumps filesVersion on each write_file call, the client diffs
    // it, and onFilesTouched fires every time — so the preview tracks the
    // latest chunk instead of sticking at the bare-shell first one.
    let prevPaths: string[] = [];
    let prevVersion: unknown = 0;
    let refreshes = 0;
    const writes = [
      { paths: ["index.html"], version: 1 },
      { paths: ["index.html"], version: 2 },
      { paths: ["index.html"], version: 3 },
      { paths: ["index.html"], version: 4 },
    ];
    for (const w of writes) {
      const touched = newlyTouchedFiles(prevPaths, w.paths);
      const bumped = filesVersionChanged(prevVersion, w.version);
      prevPaths = [...prevPaths, ...touched];
      prevVersion = w.version;
      if (touched.length || bumped) refreshes += 1;
    }
    expect(refreshes).toBe(4);
  });

  it("a second file still fires through both signals", () => {
    const touched = newlyTouchedFiles(["index.html"], ["index.html", "styles.css"]);
    expect(touched).toEqual(["styles.css"]);
    expect(filesVersionChanged(4, 5)).toBe(true);
  });
});
