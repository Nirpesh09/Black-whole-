import { describe, expect, it } from "vitest";
import {
  handleSiteRequest,
  routeFor,
  tenantCanonicalLink,
  tenantCanonicalUrl,
  tenantMetaFileResponse,
} from "../site-platform.request.server";
import { isMaintenanceActiveForPath, isMaintenanceExemptPath } from "../maintenance";
import { maintenanceDocumentHeaders, maintenanceDocumentStatus } from "../maintenance-response";

// AdSense "Low value content" section A1/A3 (2026-12-12): user-published
// sites leave the reviewed/indexed corpus, and public content routes serve
// normally during the weekly maintenance window.

describe("app host is reserved, not a tenant", () => {
  it("leaves app.blackwhole.online to the app", () => {
    expect(routeFor(new URL("https://app.blackwhole.online/"), "app.blackwhole.online")).toBeNull();
    expect(
      routeFor(new URL("https://app.blackwhole.online/dashboard"), "app.blackwhole.online"),
    ).toBeNull();
    expect(
      routeFor(new URL("https://app.blackwhole.online/auth"), "app.blackwhole.online"),
    ).toBeNull();
  });

  it("still routes real tenant subdomains and custom domains", () => {
    expect(
      routeFor(new URL("https://tutorsphere.blackwhole.online/"), "tutorsphere.blackwhole.online")
        ?.kind,
    ).toBe("tenant");
    expect(routeFor(new URL("https://example.com/"), "example.com")?.kind).toBe("tenant");
  });
});

describe("tenant canonical — always the subdomain address", () => {
  it("uses the claimed subdomain and preserves the inner path", () => {
    expect(tenantCanonicalUrl({ slug: "tutorsphere", subdomain: "tutors" }, "/tutors")).toBe(
      "https://tutors.blackwhole.online/tutors",
    );
  });

  it("falls back to the slug when no subdomain was claimed", () => {
    expect(tenantCanonicalUrl({ slug: "tutorsphere", subdomain: null }, "/")).toBe(
      "https://tutorsphere.blackwhole.online/",
    );
    expect(tenantCanonicalUrl({ slug: "tutor-market", subdomain: null }, "/pricing")).toBe(
      "https://tutor-market.blackwhole.online/pricing",
    );
  });

  it("builds the Link header from /p/, /s/ and tenant routes alike", () => {
    const site = { slug: "tutorsphere", subdomain: null };
    const pRoute = routeFor(
      new URL("https://blackwhole.online/p/tutorsphere/tutors"),
      "blackwhole.online",
    )!;
    expect(
      tenantCanonicalLink(site, pRoute, new URL("https://blackwhole.online/p/tutorsphere/tutors")),
    ).toBe('<https://tutorsphere.blackwhole.online/tutors>; rel="canonical"');
    const sRoute = routeFor(new URL("https://blackwhole.online/s/tutorsphere/"), "blackwhole.online")!;
    expect(
      tenantCanonicalLink(site, sRoute, new URL("https://blackwhole.online/s/tutorsphere/")),
    ).toBe('<https://tutorsphere.blackwhole.online/>; rel="canonical"');
    const tenantRoute = routeFor(
      new URL("https://tutorsphere.blackwhole.online/tutors"),
      "tutorsphere.blackwhole.online",
    )!;
    expect(
      tenantCanonicalLink(site, tenantRoute, new URL("https://tutorsphere.blackwhole.online/tutors")),
    ).toBe('<https://tutorsphere.blackwhole.online/tutors>; rel="canonical"');
  });
});

describe("tenant robots.txt / ads.txt interception", () => {
  it("serves disallow-all robots.txt on a tenant host, before any DB lookup", async () => {
    const res = await handleSiteRequest(
      new Request("https://tutorsphere.blackwhole.online/robots.txt"),
    );
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("text/plain");
    expect(await res?.text()).toBe("User-agent: *\nDisallow: /\n");
    expect(res?.headers.get("x-robots-tag")).toBe("noindex, follow");
  });

  it("serves an empty ads.txt on tenant and custom-domain hosts", async () => {
    for (const host of ["tutorsphere.blackwhole.online", "example.com"]) {
      const res = await handleSiteRequest(new Request(`https://${host}/ads.txt`));
      expect(res?.status).toBe(200);
      expect(res?.headers.get("content-type")).toContain("text/plain");
      expect(await res?.text()).toBe("");
    }
  });

  it("leaves apex/app robots.txt/ads.txt to the app server routes", async () => {
    expect(await handleSiteRequest(new Request("https://blackwhole.online/robots.txt"))).toBeNull();
    expect(await handleSiteRequest(new Request("https://blackwhole.online/ads.txt"))).toBeNull();
    expect(await handleSiteRequest(new Request("https://app.blackwhole.online/robots.txt"))).toBeNull();
    expect(await handleSiteRequest(new Request("https://app.blackwhole.online/ads.txt"))).toBeNull();
  });

  it("intercepts meta files under /p/ and /s/ site addresses too", async () => {
    for (const prefix of ["/p/tutorsphere", "/s/tutorsphere"]) {
      const robots = await handleSiteRequest(
        new Request(`https://blackwhole.online${prefix}/robots.txt`),
      );
      expect(robots?.status, prefix).toBe(200);
      expect(await robots?.text(), prefix).toBe("User-agent: *\nDisallow: /\n");
      expect(robots?.headers.get("x-robots-tag"), prefix).toBe("noindex, follow");
      const ads = await handleSiteRequest(
        new Request(`https://blackwhole.online${prefix}/ads.txt`),
      );
      expect(ads?.status, prefix).toBe(200);
      expect(await ads?.text(), prefix).toBe("");
    }
  });

  it("does not intercept non-GET or non-meta tenant paths", () => {
    const route = routeFor(
      new URL("https://tutorsphere.blackwhole.online/robots.txt"),
      "tutorsphere.blackwhole.online",
    )!;
    expect(tenantMetaFileResponse(route, "POST")).toBeNull();
    const page = routeFor(
      new URL("https://tutorsphere.blackwhole.online/tutors"),
      "tutorsphere.blackwhole.online",
    )!;
    expect(tenantMetaFileResponse(page, "GET")).toBeNull();
  });
});

describe("X-Robots-Tag noindex on tenant serving responses", () => {
  // The bare-slug redirect changed with the 2026-12-13 origin-isolation
  // fix: /p/<slug> now resolves the site and 301s straight to its
  // subdomain (no more no-DB slash hop), so its noindex stamp is pinned
  // where the database is mocked — site-platform-request.test.ts. The
  // stamp itself is central in handleSiteRequest; the meta-file
  // interception above proves it on a response this file can produce
  // without a database.
  it("stamps the tenant meta-file interception", async () => {
    const res = await handleSiteRequest(
      new Request("https://tutorsphere.blackwhole.online/robots.txt"),
    );
    expect(res?.status).toBe(200);
    expect(res?.headers.get("x-robots-tag")).toBe("noindex, follow");
  });
});

describe("maintenance exemption for public content routes", () => {
  const start = Date.parse("2026-12-08T18:30:00Z"); // Wednesday 00:00 IST

  it("exempts the public content corpus", () => {
    for (const path of [
      "/",
      "/pricing",
      "/features",
      "/how-it-works",
      "/use-cases",
      "/about",
      "/blog",
      "/blog/some-post",
      "/docs",
      "/docs/secrets",
      "/guides",
      "/guides/vibe-coding-tools",
      "/faq",
      "/examples",
      "/contact",
      "/editorial",
      "/privacy",
      "/terms",
      "/refunds",
      "/cookies",
      "/adsense-policy",
      "/templates",
      "/models",
      "/os",
      "/changelog",
      "/help",
      "/animations",
      "/sitemap.xml",
      "/robots.txt",
      "/ads.txt",
      "/pricing/",
      "https://blackwhole.online/blog/some-post?x=1",
    ]) {
      expect(isMaintenanceExemptPath(path), path).toBe(true);
    }
  });

  it("keeps app, auth, api and tenant paths gated", () => {
    for (const path of [
      "/dashboard",
      "/settings",
      "/usage",
      "/auth",
      "/forgot-password",
      "/reset-password",
      "/api/preview/abc",
      "/workspace/123",
      "/p/tutorsphere/",
      "/s/tutorsphere/",
      "/u/someone",
      "/models/dashboard",
      "/showcase",
    ]) {
      expect(isMaintenanceExemptPath(path), path).toBe(false);
    }
  });

  it("gate test combines window and exemption", () => {
    expect(isMaintenanceActiveForPath("/pricing", start)).toBe(false);
    expect(isMaintenanceActiveForPath("/dashboard", start)).toBe(true);
    expect(isMaintenanceActiveForPath("/dashboard", start - 1)).toBe(false);
  });

  it("headers: no Retry-After for exempt routes, unchanged otherwise", () => {
    expect(maintenanceDocumentHeaders(start, "/pricing")).toEqual({});
    expect(maintenanceDocumentHeaders(start, "/dashboard")["Retry-After"]).toBe("21600");
    expect(maintenanceDocumentHeaders(start)["Retry-After"]).toBe("21600");
  });

  it("status: exempt route keeps 200 and drops Retry-After; gated route 503s", async () => {
    const make = () =>
      new Response("<main>page</main>", {
        headers: { ...maintenanceDocumentHeaders(start), "Content-Type": "text/html" },
      });
    const exempt = maintenanceDocumentStatus(make(), "https://blackwhole.online/pricing");
    expect(exempt.status).toBe(200);
    expect(exempt.headers.get("Retry-After")).toBeNull();
    expect(await exempt.text()).toBe("<main>page</main>");

    const gated = maintenanceDocumentStatus(make(), "https://blackwhole.online/dashboard");
    expect(gated.status).toBe(503);
    expect(gated.headers.get("Retry-After")).toBe("21600");

    // No pathname: exactly the old behaviour.
    expect(maintenanceDocumentStatus(make()).status).toBe(503);
  });
});
