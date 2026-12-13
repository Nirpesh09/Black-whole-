import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { APEX_ADS_TXT, APEX_ROBOTS_TXT, apexMetaFileResponse } from "../apex-meta-files";
import { ADSENSE_PUBLISHER_ID } from "../adsense";

// Apex robots.txt/ads.txt moved from public/ static files into app code
// (2026-12-12): the platform served the static files for every host, so
// tenant subdomains claimed the apex crawl rules and ad-seller record.
// The served content must stay byte-identical to the static files it
// replaced — pinned by sha256 of public/robots.txt / public/ads.txt at
// head b8059ed7.

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

describe("apex meta files are byte-identical to the replaced static files", () => {
  it("robots.txt matches the former public/robots.txt exactly", () => {
    expect(sha256(APEX_ROBOTS_TXT)).toBe(
      "9a70f6deaf83e76c30b352d392ee14209dc6d9fb35e068a63e3902fbe33713be",
    );
  });

  it("ads.txt matches the former public/ads.txt exactly", () => {
    expect(sha256(APEX_ADS_TXT)).toBe(
      "8d8890619a928a5907f3db7947b35356dc386e8ebdcdd42c1e1d1ddbd7acaa50",
    );
  });

  it("robots.txt keeps user sites out and points at the sitemap", () => {
    expect(APEX_ROBOTS_TXT).toContain("Disallow: /p/");
    expect(APEX_ROBOTS_TXT).toContain("Disallow: /s/");
    expect(APEX_ROBOTS_TXT).toContain("User-agent: Mediapartners-Google");
    expect(APEX_ROBOTS_TXT).toContain("Sitemap: https://blackwhole.online/sitemap.xml");
  });

  it("ads.txt publisher ID stays in sync with ADSENSE_PUBLISHER_ID", () => {
    const pub = ADSENSE_PUBLISHER_ID.replace(/^ca-/, "");
    expect(APEX_ADS_TXT).toContain(`google.com, ${pub}, DIRECT, f08c47fec0942fa0`);
  });
});

describe("apexMetaFileResponse", () => {
  it("serves text/plain with an hour of cache", async () => {
    const res = apexMetaFileResponse(APEX_ROBOTS_TXT);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(await res.text()).toBe(APEX_ROBOTS_TXT);
  });
});
