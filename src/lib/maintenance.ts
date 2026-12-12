// ---------------------------------------------------------------------------
// Site-wide maintenance windows.
//
// One source of truth for every shutdown, so visitors, the gate and the
// countdown all agree on the same end time and the site reopens by itself with
// no further deploy.
//
// Two kinds of window:
//   1. `startsAt` + `durationHours` — a one-off shutdown (set the date, done).
//   2. `weekly` — a recurring window, e.g. every Wednesday 00:00–06:00 in a
//      named time zone. This is evaluated in code, so a weekly shutdown needs
//      no deploy and no cron: the gate simply becomes active when the clock
//      enters the window and lifts when it leaves.
//
// Time zones are handled with Intl rather than a fixed UTC offset, so the
// window keeps meaning "midnight local" across daylight-saving changes.
// ---------------------------------------------------------------------------

export const MAINTENANCE = {
  /** ISO timestamp when a one-off shutdown begins. */
  startsAt: "2026-11-26T08:50:00.000Z",
  /** How long a one-off shutdown lasts, in hours. */
  durationHours: 9,
  /** Flip to true to cancel the one-off window immediately. */
  cancelled: false,

  /**
   * Recurring window. Wednesday (3) from 00:00 for 6 hours, local to the
   * configured zone. Set `enabled: false` to suspend it.
   */
  weekly: {
    enabled: true,
    /** 0 = Sunday … 3 = Wednesday. */
    weekday: 3,
    /** Local hour the shutdown starts: 00:00 IST, Wednesday midnight. */
    startHour: 0,
    /** Length in hours: midnight to 06:00 the same Wednesday. */
    durationHours: 6,
    /** IANA zone. The owner's local midnight, not UTC. */
    timeZone: "Asia/Kolkata",
  },

  /**
   * Owner look-around. Visiting any URL with `?bw_bypass=<token>` sets a
   * short-lived cookie that lets that one browser through the gate. A
   * convenience switch, not a security control: it only reveals a public site.
   */
  // Retired: a static token in the client bundle proved nothing. Owners use
  // server-verified access links (/api/maintenance/link) instead.
  bypassToken: "",
  bypassCookie: "bw_maintenance_bypass",
  /** Cookie carrying a time-limited access link token. */
  accessCookie: "bw_access",
} as const;

const HOUR_MS = 60 * 60 * 1000;

/** Wall-clock parts of an instant, as seen in a specific time zone. */
function partsInTz(instant: number, timeZone: string) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") % 24,
    minute: get("minute"),
    second: get("second"),
  };
}

/** Offset of a time zone at an instant, in ms (positive east of UTC). */
function zoneOffsetMs(instant: number, timeZone: string): number {
  const p = partsInTz(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - instant;
}

/** Convert a wall-clock date/time in a zone to a UTC instant. */
function localWallToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, 0, 0);
  // Two passes settle the offset across a DST boundary.
  const first = guess - zoneOffsetMs(guess, timeZone);
  return guess - zoneOffsetMs(first, timeZone);
}

export interface MaintenanceWindow {
  start: number;
  end: number;
  kind: "one-off" | "weekly";
}

/** The one-off window, if it is configured sanely. */
function oneOffWindow(): MaintenanceWindow | null {
  if (MAINTENANCE.cancelled) return null;
  const start = Date.parse(MAINTENANCE.startsAt);
  if (!Number.isFinite(start)) return null;
  const end = start + MAINTENANCE.durationHours * HOUR_MS;
  if (end <= start) return null;
  return { start, end, kind: "one-off" };
}

/**
 * Candidate recurring windows around an instant. Yesterday is included because
 * a window that began before local midnight can still be running.
 */
function weeklyWindowsAround(nowMs: number): MaintenanceWindow[] {
  const w = MAINTENANCE.weekly;
  if (!w.enabled) return [];
  if (!Number.isFinite(w.durationHours) || w.durationHours <= 0) return [];

  const local = partsInTz(nowMs, w.timeZone);
  const windows: MaintenanceWindow[] = [];
  for (const dayShift of [-1, 0]) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + dayShift));
    if (day.getUTCDay() !== w.weekday) continue;
    const start = localWallToUtc(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      w.startHour,
      w.timeZone,
    );
    windows.push({ start, end: start + w.durationHours * HOUR_MS, kind: "weekly" });
  }
  return windows;
}

/** The window covering an instant, if any. */
export function activeWindowAt(nowMs: number): MaintenanceWindow | null {
  const oneOff = oneOffWindow();
  if (oneOff && nowMs >= oneOff.start && nowMs < oneOff.end) return oneOff;
  for (const win of weeklyWindowsAround(nowMs)) {
    if (nowMs >= win.start && nowMs < win.end) return win;
  }
  return null;
}

/** Start of the one-off window (kept for existing callers). */
export function maintenanceStartsAt(): number {
  return Date.parse(MAINTENANCE.startsAt);
}

/** End of the window covering `nowMs`, or of the one-off window if none. */
export function maintenanceEndsAt(nowMs: number = Date.now()): number {
  const active = activeWindowAt(nowMs);
  if (active) return active.end;
  return maintenanceStartsAt() + MAINTENANCE.durationHours * HOUR_MS;
}

/**
 * Pure time test. A window with a broken timestamp is treated as inactive: a
 * typo must never take the site down forever.
 */
export function isMaintenanceActiveAt(nowMs: number): boolean {
  return activeWindowAt(nowMs) !== null;
}

/** Whether the gate is up right now. */
export function isMaintenanceActive(): boolean {
  return isMaintenanceActiveAt(Date.now());
}

// ---------------------------------------------------------------------------
// Public content routes are exempt from the maintenance 503.
//
// The weekly window (Wed 00:00–06:00 IST) lands in prime review hours, and
// a crawler/reviewer hitting a 503 on the homepage, blog or docs reads the
// site as "not ready" (AdSense report 2026-12-12, A3/C2). Marketing,
// editorial, docs and trust pages therefore serve normally during the
// window; the app, auth, API and tenant/user-site paths keep the gate.
//
// This predicate is the seam: callers that know the pathname pass it in —
// the root route's gate check, maintenanceDocumentHeaders and
// maintenanceDocumentStatus (src/lib/maintenance-response.ts, wired from
// src/server.ts with request.url). Exact matches only, plus the blog/docs/
// guides children, so lookalikes such as /models/dashboard (an app page)
// stay gated.
// ---------------------------------------------------------------------------

const MAINTENANCE_EXEMPT_EXACT = new Set([
  "/",
  "/pricing",
  "/features",
  "/how-it-works",
  "/use-cases",
  "/about",
  "/blog",
  "/docs",
  "/guides",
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
]);

const MAINTENANCE_EXEMPT_PREFIXES = ["/blog/", "/docs/", "/guides/"];

/**
 * True when a public content path serves normally during a maintenance
 * window. Accepts a pathname or a full URL; query/hash and a trailing
 * slash do not change the answer.
 */
export function isMaintenanceExemptPath(pathnameOrUrl: string): boolean {
  let path = pathnameOrUrl;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return false;
    }
  } else {
    path = path.split(/[?#]/)[0];
  }
  path = path.toLowerCase();
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  if (MAINTENANCE_EXEMPT_EXACT.has(path)) return true;
  return MAINTENANCE_EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/** Gate test for one path: active window and not a public content route. */
export function isMaintenanceActiveForPath(
  pathnameOrUrl: string,
  nowMs: number = Date.now(),
): boolean {
  return isMaintenanceActiveAt(nowMs) && !isMaintenanceExemptPath(pathnameOrUrl);
}

/** Milliseconds left in the active window (0 when none is running). */
export function maintenanceRemainingMs(nowMs: number = Date.now()): number {
  const active = activeWindowAt(nowMs);
  return active ? Math.max(0, active.end - nowMs) : 0;
}

/** Length of the active window in hours, for the countdown copy. */
export function activeWindowHours(nowMs: number = Date.now()): number {
  const active = activeWindowAt(nowMs);
  if (!active) return MAINTENANCE.durationHours;
  return Math.round(((active.end - active.start) / HOUR_MS) * 10) / 10;
}

/** Next scheduled recurring window start after an instant (for the countdown). */
export function nextWeeklyWindowStart(nowMs: number = Date.now()): number | null {
  const w = MAINTENANCE.weekly;
  if (!w.enabled) return null;
  const local = partsInTz(nowMs, w.timeZone);
  for (let shift = 0; shift <= 7; shift++) {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + shift));
    if (day.getUTCDay() !== w.weekday) continue;
    const start = localWallToUtc(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      w.startHour,
      w.timeZone,
    );
    if (start > nowMs) return start;
  }
  return null;
}

/** True when this browser presented the owner bypass token. */
export function hasMaintenanceBypass(): boolean {
  // The static bypass cookie is no longer honoured (anyone could set it).
  return false;
}

function legacyHasMaintenanceBypass(): boolean {
  try {
    if (typeof document === "undefined") return false;
    return document.cookie
      .split(";")
      .some((c) => c.trim().startsWith(`${MAINTENANCE.bypassCookie}=`));
  } catch {
    return false;
  }
}

/** Store the owner bypass cookie from a `?bw_bypass=` visit. */
export function acceptBypassFromUrl(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const token = new URLSearchParams(window.location.search).get("bw_bypass");
    if (false as boolean && token && token === MAINTENANCE.bypassToken) {
      document.cookie = `${MAINTENANCE.bypassCookie}=1; Path=/; Max-Age=86400; SameSite=Lax`;
      return true;
    }
  } catch {
    // Cosmetic; never throw on a closed site.
  }
  return false;
}

/** Server-side cookie check for the request middleware. */
export function requestHasBypass(cookieHeader: string | null): boolean {
  void cookieHeader;
  void legacyHasMaintenanceBypass;
  return false;
}

export function legacyRequestHasBypass(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(";")
    .some((c) => c.trim().startsWith(`${MAINTENANCE.bypassCookie}=`));
}
