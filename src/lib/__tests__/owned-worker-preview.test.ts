import { afterEach, describe, expect, it, vi } from "vitest";
import { routeFor } from "../site-platform.request.server";

const preview = "blackwhole-app.parulnirpesh.workers.dev";
const route = (host: string) => routeFor(new URL(`https://${host}/api/health`), host);

afterEach(() => vi.unstubAllEnvs());

describe("owned-only Worker dashboard preview", () => {
  it("routes the exact dedicated host to the app on opt-in only", () => {
    vi.stubEnv("BW_SUPABASE_ONLY", "1");
    expect(route(preview)).toBeNull();
    vi.stubEnv("BW_SUPABASE_ONLY", "0");
    expect(route(preview)?.kind).toBe("tenant");
  });

  it("keeps unrelated subdomains and preview hosts outside the app", () => {
    vi.stubEnv("BW_SUPABASE_ONLY", "1");
    expect(route("other.parulnirpesh.workers.dev")?.kind).toBe("tenant");
    expect(route("published-example.blackwhole.online")?.kind).toBe("tenant");
    expect(route("blackwhole.online")).toBeNull();
  });
});
