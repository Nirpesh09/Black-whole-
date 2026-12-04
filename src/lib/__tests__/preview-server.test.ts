import { describe, expect, it } from "vitest";
import {
  internalProbeCommand,
  internalStatusIsAlive,
  parseProbeStatus,
} from "../agent-preview.server";
import { detachCommand } from "../daytona-sandbox.server";

// Regression tests for the 2026-12-04 preview failure: the "3D Bike Landing
// Page" run finished with all 4 files and passing checks, but the workspace
// Preview tab stayed on "Your live preview will appear here." while the
// activity log showed "Dev server did not answer port 3000" six times,
// `npx serve` killed at 120s (exit -1), `python3 -m http.server` failing
// with exit 1 (port already in use), and `npm install -g serve` failing
// with exit 243. The causes were: (1) run_dev_server proved liveness only
// by fetching the public ingress URL, which can fail while the server is
// genuinely listening — the automatic preview already probes from inside
// the machine, run_dev_server did not; (2) Daytona's command runner
// silently ignored `background: true`, so a server start blocked until its
// timeout and was killed.

describe("parseProbeStatus", () => {
  it("parses a printed HTTP status", () => {
    expect(parseProbeStatus("200\n")).toBe(200);
    expect(parseProbeStatus("  404  ")).toBe(404);
    expect(parseProbeStatus("0\n")).toBe(0);
  });

  it("returns null when the probe printed nothing usable", () => {
    expect(parseProbeStatus("")).toBeNull();
    expect(parseProbeStatus("   \n")).toBeNull();
    expect(parseProbeStatus("error: connection refused")).toBeNull();
  });
});

describe("internalStatusIsAlive", () => {
  it("treats any 2xx–4xx answer as a live server", () => {
    expect(internalStatusIsAlive(200)).toBe(true);
    expect(internalStatusIsAlive(301)).toBe(true);
    expect(internalStatusIsAlive(404)).toBe(true);
    expect(internalStatusIsAlive(499)).toBe(true);
  });

  it("does not treat a failed probe or a 5xx as alive", () => {
    expect(internalStatusIsAlive(null)).toBe(false);
    expect(internalStatusIsAlive(0)).toBe(false);
    expect(internalStatusIsAlive(500)).toBe(false);
    expect(internalStatusIsAlive(199)).toBe(false);
  });
});

describe("internalProbeCommand", () => {
  it("probes the given port on localhost with a bounded fetch", () => {
    const cmd = internalProbeCommand(3000);
    expect(cmd).toContain("http://127.0.0.1:3000/");
    expect(cmd).toContain("AbortSignal.timeout(4000)");
    expect(cmd).toContain("node -e");
  });

  it("uses the preview port when asked", () => {
    expect(internalProbeCommand(4321)).toContain("http://127.0.0.1:4321/");
  });
});

describe("detachCommand", () => {
  it("keeps the original command verbatim and detaches it", () => {
    const wrapped = detachCommand("npx serve -s . -l 3000");
    expect(wrapped).toContain("npx serve -s . -l 3000");
    expect(wrapped).toContain("nohup");
    expect(wrapped).toContain("2>&1");
    expect(wrapped).toContain("< /dev/null");
    // The shell backgrounds it, so the call returns immediately instead of
    // blocking until the server's timeout kills it.
    expect(wrapped.trimEnd()).toMatch(/&\s+echo "detached:\$!"$/);
  });

  it("captures output to a per-process log so a dead server stays diagnosable", () => {
    const wrapped = detachCommand("python3 -m http.server 3000");
    expect(wrapped).toContain("/home/user/.blackhole/bg-$$.log");
    expect(wrapped).toContain("mkdir -p /home/user/.blackhole");
  });

  it("does not break commands that already contain quotes", () => {
    const wrapped = detachCommand("node server.mjs --title 'Bike Shop'");
    expect(wrapped).toContain("node server.mjs --title 'Bike Shop'");
    expect(wrapped).toContain("nohup");
  });
});
