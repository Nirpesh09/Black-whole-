// ---------------------------------------------------------------------------
// Site-wide maintenance window.
//
// One source of truth for the shutdown: every visitor and every server
// request derives the same end time from the constants below, so the site
// reopens by itself the moment the window ends. Nothing has to be deployed
// again to reopen it — that is the whole point of a fixed timestamp rather
// than a "how many hours left" counter that starts per visitor.
//
// To take the site down again later: set `startsAt` to the new ISO time and
// `durationHours` to the length you want. To cancel an active window early,
// set `cancelled: true` (reopens immediately, keeps the config for reference).
// ---------------------------------------------------------------------------

export const MAINTENANCE = {
  /** ISO timestamp when the shutdown begins. */
  startsAt: "2026-11-25T14:25:00.000Z",
  /** How long the site stays closed, in hours. */
  durationHours: 8,
  /** Flip to true to reopen immediately without waiting out the window. */
  cancelled: false,
  /**
   * Owner look-around. Visiting any URL with `?bw_bypass=<token>` sets a
   * short-lived cookie that lets that one browser through the gate, so the
   * site can be inspected while it is closed to the public. It is a
   * convenience switch, not a security control: it only reveals a public
   * website that the owner already owns.
   */
  bypassToken: "bw-owner-look-2026",
  bypassCookie: "bw_maintenance_bypass",
} as const;

/** Epoch ms when the window opens. */
export function maintenanceStartsAt(): number {
  const t = Date.parse(MAINTENANCE.startsAt);
  return Number.isFinite(t) ? t : 0;
}

/** Epoch ms when the window closes and the site reopens by itself. */
export function maintenanceEndsAt(): number {
  return maintenanceStartsAt() + MAINTENANCE.durationHours * 60 * 60 * 1000;
}

/**
 * Pure time test, so it can be reasoned about (and tested) without a clock.
 * A window with a broken timestamp is treated as inactive: a typo must never
 * take the site down forever.
 */
export function isMaintenanceActiveAt(nowMs: number): boolean {
  if (MAINTENANCE.cancelled) return false;
  const start = maintenanceStartsAt();
  const end = maintenanceEndsAt();
  if (!start || end <= start) return false;
  return nowMs >= start && nowMs < end;
}

/** Whether the gate is up right now. */
export function isMaintenanceActive(): boolean {
  return isMaintenanceActiveAt(Date.now());
}

/** Milliseconds left in the window (0 once it has ended). */
export function maintenanceRemainingMs(nowMs: number = Date.now()): number {
  return Math.max(0, maintenanceEndsAt() - nowMs);
}

/** True when this browser presented the owner bypass token. */
export function hasMaintenanceBypass(): boolean {
  try {
    if (typeof document === "undefined") return false;
    return document.cookie
      .split(";")
      .some((c) => c.trim().startsWith(`${MAINTENANCE.bypassCookie}=`));
  } catch {
    return false;
  }

  // Without a server middleware there is no Set-Cookie step, so the owner's
  // bypass link is honoured here instead: visiting ?bw_bypass=<token> stores the
  // cookie and lets that browser through.
  try {
    if (typeof window !== "undefined") {
      const token = new URLSearchParams(window.location.search).get("bw_bypass");
      if (token && token === MAINTENANCE.bypassToken) {
        document.cookie = `${MAINTENANCE.bypassCookie}=1; Path=/; Max-Age=86400; SameSite=Lax`;
        return true;
      }
    }
  } catch {
    // Cosmetic; never throw on a closed site.
  }

  return false;
}

/** Server-side cookie check for the request middleware. */
export function requestHasBypass(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(";")
    .some((c) => c.trim().startsWith(`${MAINTENANCE.bypassCookie}=`));
}
