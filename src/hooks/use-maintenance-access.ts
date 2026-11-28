import { useEffect, useState } from "react";
import { MAINTENANCE } from "@/lib/maintenance";

function readCookie(name: string): string | null {
  try {
    const hit = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${name}=`));
    return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
  } catch {
    return null;
  }
}

/**
 * True when this browser holds a valid time-limited access link.
 *
 * The token is only ever *checked* here. Validity is decided by
 * /api/maintenance/verify on the server, because the signature is made with a
 * server secret and the browser must not be able to mint or extend one.
 *
 * A link arrives as `?access=<token>`; once verified it is stored in a cookie
 * that expires exactly when the link does, so refreshing keeps working for the
 * agreed minutes and stops working the moment the window is over.
 */
export function useMaintenanceAccess(): boolean {
  const [granted, setGranted] = useState(false);

  useEffect(() => {
    let alive = true;

    async function check() {
      let fromUrl: string | null = null;
      try {
        fromUrl = new URLSearchParams(window.location.search).get("access");
      } catch {
        fromUrl = null;
      }
      const token = fromUrl ?? readCookie(MAINTENANCE.accessCookie);
      if (!token) return;

      try {
        const res = await fetch(`/api/maintenance/verify?t=${encodeURIComponent(token)}`, {
          headers: { accept: "application/json" },
        });
        if (!res.ok) return;
        const payload = (await res.json()) as { data?: { valid?: boolean; expiresAt?: string } };
        if (!alive) return;

        if (payload?.data?.valid === true) {
          const expiresAt = payload.data.expiresAt ? Date.parse(payload.data.expiresAt) : 0;
          const maxAge = expiresAt ? Math.max(30, Math.floor((expiresAt - Date.now()) / 1000)) : 1800;
          document.cookie = `${MAINTENANCE.accessCookie}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
          setGranted(true);
          return;
        }

        // A stale or tampered link should not linger in the cookie.
        document.cookie = `${MAINTENANCE.accessCookie}=; Path=/; Max-Age=0; SameSite=Lax`;
      } catch {
        // Network trouble must never turn a closed site into an error page.
      }
    }

    void check();
    return () => {
      alive = false;
    };
  }, []);

  return granted;
}
