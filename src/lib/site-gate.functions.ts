import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

/** Public Turnstile site key (safe to expose) — empty when not configured. */
export const getSiteGateConfig = createServerFn({ method: "GET" }).handler(async () => ({
  siteKey: process.env["TURNSTILE_SITE_KEY"] ?? "",
}));

/**
 * Visitor gate: blocks VPN / proxy / Tor networks and verifies the
 * Cloudflare Turnstile challenge server-side before the site opens.
 */
export const verifySiteVisitor = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => z.object({ token: z.string().max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const req = getRequest();
    const { clientIp } = await import("./auth-guard.server");
    const { ipIntel } = await import("./admin-device.server");
    const ip = req?.headers ? clientIp(req.headers) : null;

    if (ip) {
      const intel = await ipIntel(ip);
      if (intel.vpn || intel.proxy || intel.tor) {
        const kind = [intel.vpn && "VPN", intel.proxy && "proxy", intel.tor && "Tor"]
          .filter(Boolean)
          .join(" / ");
        return { ok: false as const, reason: "network" as const, message: `${kind} detected. Turn it off and reload to enter Black Hole.` };
      }
    }

    const secret = process.env["TURNSTILE_SECRET_KEY"];
    if (secret) {
      const body = new FormData();
      body.append("secret", secret);
      body.append("response", data.token);
      if (ip) body.append("remoteip", ip);
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body,
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean };
      if (!json.success) {
        return { ok: false as const, reason: "challenge" as const, message: "Verification failed. Please try again." };
      }
    }
    return { ok: true as const };
  });
