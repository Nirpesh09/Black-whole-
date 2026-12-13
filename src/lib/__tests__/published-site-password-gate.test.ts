import { describe, expect, it, vi } from "vitest";

// Regression tests for the 2026-12-12 password-gate bypass: getPublishedSite
// returned projects.published_html for ANY published slug with no ACCESS
// check, so a password-protected site's homepage was readable by anyone who
// knew its name. loadPublishedSite must withhold the HTML (and the SEO head
// extracted from it) unless the visitor carries the same gate cookie the
// serving path checks, and must behave exactly as before for public sites.

type Row = Record<string, unknown>;

const SECRET_HTML =
  "<html><head><title>Secret Title</title>" +
  '<meta name="description" content="secret description"></head>' +
  "<body>secret home</body></html>";
const PUBLIC_HTML =
  "<html><head><title>Public Title</title></head><body>public home</body></html>";

const PROJECT_ROWS: Row[] = [
  {
    id: "proj-public",
    name: "Public Site",
    slug: "public-site",
    user_id: "u1",
    published: true,
    published_html: PUBLIC_HTML,
  },
  {
    id: "proj-secret",
    name: "Secret Site",
    slug: "secret-site",
    user_id: "u1",
    published: true,
    published_html: SECRET_HTML,
  },
  {
    id: "proj-draft",
    name: "Draft Site",
    slug: "draft-site",
    user_id: "u1",
    published: false,
    published_html: PUBLIC_HTML,
  },
  {
    // ACCESS=password but no hash stored: the serving gate lets this
    // through (hasSiteAccess requires a hash), so this path must too.
    id: "proj-nohash",
    name: "No Hash Site",
    slug: "nohash-site",
    user_id: "u1",
    published: true,
    published_html: PUBLIC_HTML,
  },
];

const CONFIG_ROWS: Row[] = [
  { key: "ACCESS", value: "public", project_id: "proj-public" },
  { key: "ACCESS", value: "password", project_id: "proj-secret" },
  { key: "PASSWORD_HASH", value: "v1:testsalt:testhash", project_id: "proj-secret" },
  { key: "ACCESS", value: "password", project_id: "proj-nohash" },
];

let configError: { message: string } | null = null;

class FakeQuery {
  private table: string;
  private filters: Array<(row: Row) => boolean> = [];

  constructor(table: string) {
    this.table = table;
  }

  select(): this {
    return this;
  }

  eq(col: string, value: unknown): this {
    this.filters.push((row) => row[col] === value);
    return this;
  }

  in(col: string, values: unknown[]): this {
    this.filters.push((row) => values.includes(row[col]));
    return this;
  }

  private rows(): Row[] {
    const all =
      this.table === "projects"
        ? PROJECT_ROWS
        : this.table === "project_configs"
          ? CONFIG_ROWS
          : [];
    return all.filter((row) => this.filters.every((f) => f(row)));
  }

  async maybeSingle(): Promise<{ data: Row | null; error: null }> {
    return { data: this.rows()[0] ?? null, error: null };
  }

  then(
    resolve: (value: { data: Row[] | null; error: { message: string } | null }) => void,
    reject: (reason: unknown) => void,
  ): Promise<void> {
    if (this.table === "project_configs" && configError) {
      return Promise.resolve({ data: null, error: configError }).then(resolve, reject);
    }
    return Promise.resolve({ data: this.rows(), error: null }).then(resolve, reject);
  }
}

const fakeDb = {
  from: (table: string) => new FakeQuery(table),
};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: fakeDb,
}));

// The password gate needs a server secret; the test sets one.
process.env.SITE_GATE_SECRET = "test-gate-secret";

import { loadPublishedSite } from "../public.functions";
import { siteCookieValue } from "../site-platform.server";

function requestWithCookie(cookie?: string): Request {
  return new Request("https://blackwhole.online/p/secret-site", {
    headers: cookie ? { cookie } : {},
  });
}

describe("loadPublishedSite password gate", () => {
  it("withholds html and seo for a password site without the gate cookie", async () => {
    const site = await loadPublishedSite("secret-site", requestWithCookie());
    expect(site).not.toBeNull();
    expect(site?.gated).toBe(true);
    expect(site?.html).toBeNull();
    expect(site?.seo).toEqual({ title: null, description: null, ogImage: null });
    // The gate page itself shows the site name, so name may stay.
    expect(site?.name).toBe("Secret Site");
  });

  it("withholds html for a password site with a wrong gate cookie", async () => {
    const site = await loadPublishedSite(
      "secret-site",
      requestWithCookie("bw_site_secret-site=not-the-token"),
    );
    expect(site?.gated).toBe(true);
    expect(site?.html).toBeNull();
  });

  it("withholds html when there is no request at all", async () => {
    const site = await loadPublishedSite("secret-site", null);
    expect(site?.gated).toBe(true);
    expect(site?.html).toBeNull();
  });

  it("returns html for a password site with the valid gate cookie", async () => {
    const token = siteCookieValue("secret-site", "v1:testsalt:testhash");
    const site = await loadPublishedSite(
      "secret-site",
      requestWithCookie(`bw_site_secret-site=${token}`),
    );
    expect(site?.gated).toBe(false);
    expect(site?.html).toContain("secret home");
    expect(site?.seo.title).toBe("Secret Title");
  });

  it("returns html for a public site exactly as before", async () => {
    const site = await loadPublishedSite("public-site", requestWithCookie());
    expect(site?.gated).toBe(false);
    expect(site?.html).toContain("public home");
    // View beacon still injected at serve time.
    expect(site?.html).toContain("/api/site-view?p=proj-public");
    expect(site?.seo.title).toBe("Public Title");
    expect(site?.hide_badge).toBe(false);
    expect(site?.owner_id).toBe("u1");
  });

  it("does not lock a password site with no stored hash (serving-gate parity)", async () => {
    const site = await loadPublishedSite("nohash-site", requestWithCookie());
    expect(site?.gated).toBe(false);
    expect(site?.html).toContain("public home");
  });

  it("returns null for unknown and unpublished slugs", async () => {
    expect(await loadPublishedSite("nope", requestWithCookie())).toBeNull();
    expect(await loadPublishedSite("draft-site", requestWithCookie())).toBeNull();
  });

  it("fails closed when the access config cannot be read", async () => {
    configError = { message: "boom" };
    try {
      const site = await loadPublishedSite("public-site", requestWithCookie());
      expect(site?.gated).toBe(true);
      expect(site?.html).toBeNull();
    } finally {
      configError = null;
    }
  });
});
