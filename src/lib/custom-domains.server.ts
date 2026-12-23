// Custom domains for published user sites, backed by Cloudflare for SaaS
// (Custom Hostnames). Cloudflare verifies ownership and issues HTTPS; our
// request router (site-platform.request.server.ts) then serves the project
// whose CUSTOM_DOMAIN config matches the incoming host.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { configuredServiceRoleKey } from "@/lib/supabase-endpoint.server";
import {
  signDomainBinding,
  verifyDomainBinding,
} from "./custom-domain-binding.server";

const CF_API_VERSION = "client/v4";

export const DOMAIN_RE =
  /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const RESERVED =
  /(^|\.)blackwhole\.online$|(^|\.)lovable\.app$|(^|\.)lovable\.dev$/;

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
}

export function validateDomain(d: string): string | null {
  if (!DOMAIN_RE.test(d)) return "Enter a domain like www.example.com";
  if (RESERVED.test(d))
    return "That address belongs to Black Hole and cannot be connected.";
  return null;
}

export type DomainRecord = {
  type: string;
  name: string;
  value: string;
  purpose: string;
};
export type DomainStatus = {
  domain: string | null;
  state: "none" | "pending" | "active" | "error" | "not_configured";
  hostnameStatus?: string;
  sslStatus?: string;
  records: DomainRecord[];
  errors: string[];
};

function cfConfig() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const cfKey = process.env["CLOUDFLARE_API_KEY"];
  const zoneId = process.env["CLOUDFLARE_ZONE_ID"];
  const target = process.env["CLOUDFLARE_SAAS_TARGET"];
  if (!lovableKey || !cfKey || !zoneId || !target) return null;
  const base = (
    process.env["CONNECTOR_GATEWAY_BASE_URL"] ??
    "https://connector-gateway.lovable.dev"
  ).replace(/\/$/, "");
  return {
    api: `${base}/cloudflare/${CF_API_VERSION}/zones/${zoneId}/custom_hostnames`,
    target,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": cfKey,
      "Content-Type": "application/json",
    },
  };
}

type CfHostname = {
  id: string;
  hostname: string;
  status?: string;
  ownership_verification?: { type?: string; name?: string; value?: string };
  verification_errors?: string[];
  ssl?: {
    status?: string;
    validation_records?: { txt_name?: string; txt_value?: string }[];
    validation_errors?: { message?: string }[];
  };
};

async function cf<T>(
  url: string,
  init: RequestInit,
  cfg: NonNullable<ReturnType<typeof cfConfig>>,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: cfg.headers,
    redirect: "error",
  });
  const body = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: T;
    errors?: { code?: number; message?: string }[];
  } | null;
  if (!res.ok || !body?.success) {
    const msg = body?.errors?.[0]?.message ?? `HTTP ${res.status}`;
    console.error(
      `[custom-domains] Cloudflare request failed [${res.status}]: ${msg}`,
    );
    if (res.status === 403)
      throw new Error(
        "The Cloudflare connection lacks the SSL and Certificates permission for this zone.",
      );
    throw new Error(`Cloudflare: ${msg}`);
  }
  return body.result as T;
}

export function toStatus(
  domain: string,
  h: CfHostname | null,
  target: string,
): DomainStatus {
  const records: DomainRecord[] = [
    {
      type: "CNAME",
      name: domain,
      value: target,
      purpose: "Points your domain at Black Hole",
    },
  ];
  if (h?.ownership_verification?.name && h.ownership_verification.value) {
    records.push({
      type: (h.ownership_verification.type ?? "txt").toUpperCase(),
      name: h.ownership_verification.name,
      value: h.ownership_verification.value,
      purpose: "Proves you own the domain",
    });
  }
  for (const v of h?.ssl?.validation_records ?? []) {
    if (v.txt_name && v.txt_value)
      records.push({
        type: "TXT",
        name: v.txt_name,
        value: v.txt_value,
        purpose: "Lets us issue HTTPS",
      });
  }
  const errors = [
    ...(h?.verification_errors ?? []),
    ...(h?.ssl?.validation_errors ?? [])
      .map((e) => e.message ?? "")
      .filter(Boolean),
  ];
  const active = h?.status === "active" && h.ssl?.status === "active";
  return {
    domain,
    state: !h
      ? "error"
      : active
        ? "active"
        : errors.length && h.status !== "pending"
          ? "error"
          : "pending",
    hostnameStatus: h?.status,
    sslStatus: h?.ssl?.status,
    records,
    errors,
  };
}

async function assertOwner(projectId: string, userId: string) {
  const { data } = await supabaseAdmin
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("That project does not belong to you.");
}

async function readConfig(projectId: string) {
  const { data } = await supabaseAdmin
    .from("project_configs")
    .select("key, value")
    .eq("project_id", projectId)
    .in("key", [
      "CUSTOM_DOMAIN",
      "CUSTOM_DOMAIN_CF_ID",
      "CUSTOM_DOMAIN_BINDING",
    ]);
  const m = Object.fromEntries(
    ((data ?? []) as { key: string; value: string }[]).map((r) => [
      r.key,
      r.value,
    ]),
  );
  return {
    domain: m["CUSTOM_DOMAIN"] ?? null,
    cfId: m["CUSTOM_DOMAIN_CF_ID"] ?? null,
    signature: m["CUSTOM_DOMAIN_BINDING"] ?? null,
  };
}

function bindingSecret(): string {
  return process.env.CUSTOM_DOMAIN_BINDING_SECRET || configuredServiceRoleKey();
}

function requireBoundDomain(
  projectId: string,
  userId: string,
  config: Awaited<ReturnType<typeof readConfig>>,
) {
  if (
    !config.cfId ||
    !config.domain ||
    !verifyDomainBinding(
      bindingSecret(),
      {
        projectId,
        userId,
        domain: config.domain,
        cfId: config.cfId,
      },
      config.signature,
    )
  ) {
    throw new Error(
      "This domain connection needs owner verification before it can be modified.",
    );
  }
  return config.cfId;
}

async function writeConfig(
  projectId: string,
  userId: string,
  key: string,
  value: string,
) {
  const { error } = await supabaseAdmin
    .from("project_configs")
    .upsert(
      {
        project_id: projectId,
        user_id: userId,
        key,
        value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,key" },
    );
  if (error) throw new Error("Could not save the domain.");
}

async function deleteConfig(projectId: string) {
  await supabaseAdmin
    .from("project_configs")
    .delete()
    .eq("project_id", projectId)
    .in("key", [
      "CUSTOM_DOMAIN",
      "CUSTOM_DOMAIN_CF_ID",
      "CUSTOM_DOMAIN_BINDING",
    ]);
}

export async function getDomainStatus(
  projectId: string,
  userId: string,
): Promise<DomainStatus> {
  await assertOwner(projectId, userId);
  const current = await readConfig(projectId);
  const { domain, cfId } = current;
  if (!domain) return { domain: null, state: "none", records: [], errors: [] };
  const cfg = cfConfig();
  if (!cfg) return { domain, state: "not_configured", records: [], errors: [] };
  if (!cfId)
    return {
      domain,
      state: "error",
      records: [],
      errors: ["Reconnect this domain to finish setup."],
    };
  try {
    requireBoundDomain(projectId, userId, current);
  } catch {
    return {
      domain,
      state: "error",
      records: [],
      errors: ["Domain ownership binding needs verification."],
    };
  }
  const h = await cf<CfHostname>(
    `${cfg.api}/${encodeURIComponent(cfId)}`,
    { method: "GET" },
    cfg,
  );
  return toStatus(domain, h, cfg.target);
}

export async function connectDomain(
  projectId: string,
  userId: string,
  raw: string,
): Promise<DomainStatus> {
  await assertOwner(projectId, userId);
  const domain = normalizeDomain(raw);
  const invalid = validateDomain(domain);
  if (invalid) throw new Error(invalid);

  // One domain, one project: refuse a host another project already claims.
  const { data: claims } = await supabaseAdmin
    .from("project_configs")
    .select("project_id")
    .eq("key", "CUSTOM_DOMAIN")
    .eq("value", domain);
  if ((claims ?? []).some((c) => c.project_id !== projectId))
    throw new Error("That domain is already connected to another project.");

  const cfg = cfConfig();
  if (!cfg)
    throw new Error(
      "Custom domains are not switched on yet. The site owner must finish Cloudflare setup.",
    );

  const current = await readConfig(projectId);
  if (!bindingSecret()) throw new Error("Domain binding key not configured.");
  if (current.cfId) requireBoundDomain(projectId, userId, current);
  if (current.cfId && current.domain !== domain) {
    await cf(
      `${cfg.api}/${encodeURIComponent(current.cfId)}`,
      { method: "DELETE" },
      cfg,
    );
  }

  let h: CfHostname;
  if (current.cfId && current.domain === domain) {
    h = await cf<CfHostname>(
      `${cfg.api}/${encodeURIComponent(current.cfId)}`,
      { method: "GET" },
      cfg,
    );
  } else {
    h = await cf<CfHostname>(
      cfg.api,
      {
        method: "POST",
        body: JSON.stringify({
          hostname: domain,
          ssl: { method: "txt", type: "dv" },
        }),
      },
      cfg,
    );
  }
  if (!h.id || normalizeDomain(h.hostname) !== domain)
    throw new Error("Provider domain mismatch.");
  await writeConfig(projectId, userId, "CUSTOM_DOMAIN", domain);
  await writeConfig(projectId, userId, "CUSTOM_DOMAIN_CF_ID", h.id);
  await writeConfig(
    projectId,
    userId,
    "CUSTOM_DOMAIN_BINDING",
    signDomainBinding(bindingSecret(), {
      projectId,
      userId,
      domain,
      cfId: h.id,
    }),
  );
  return toStatus(domain, h, cfg.target);
}

export async function disconnectDomain(
  projectId: string,
  userId: string,
): Promise<{ ok: true }> {
  await assertOwner(projectId, userId);
  const current = await readConfig(projectId);
  const cfg = cfConfig();
  if (current.cfId) {
    const cfId = requireBoundDomain(projectId, userId, current);
    if (!cfg) throw new Error("Domain connector not configured.");
    await cf(
      `${cfg.api}/${encodeURIComponent(cfId)}`,
      { method: "DELETE" },
      cfg,
    );
  }
  await deleteConfig(projectId);
  return { ok: true };
}
