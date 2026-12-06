/**
 * Public list prices for the coding tools buyers compare Black Whole with.
 *
 * Every number here is a vendor's own published list price for its entry
 * PAID monthly tier, read from the vendor's pricing page on 6 Dec 2026.
 * Nothing is estimated or annualised: Black Whole sells one-time 1-month
 * plans, so the like-for-like comparison is one month at list price.
 *
 * Keep this file as the single source of truth — the pricing-page charts
 * read only from here. When a vendor changes its price, change it here and
 * update `PRICES_CHECKED_ON` so the page never shows a stale claim as fresh.
 */
import claudeLogo from "@lobehub/icons-static-svg/icons/claude-color.svg";
import copilotLogo from "@lobehub/icons-static-svg/icons/copilot-color.svg";
import cursorLogo from "@lobehub/icons-static-svg/icons/cursor.svg";
import lovableLogo from "@lobehub/icons-static-svg/icons/lovable-color.svg";
import replitLogo from "@lobehub/icons-static-svg/icons/replit-color.svg";
import v0Logo from "@lobehub/icons-static-svg/icons/v0.svg";
import windsurfLogo from "@lobehub/icons-static-svg/icons/windsurf.svg";

/**
 * USD → INR for the rupee price charts (Wise / Yahoo close, 6 Dec 2026:
 * 1 USD ≈ 92.98 INR). Rounded to 93 so the bars read as clean rupees.
 */
export const USD_INR = 93;

/** The day every competitor price below was read from its vendor page. */
export const PRICES_CHECKED_ON = "6 Dec 2026";

export type CompetitorTool = {
  key: string;
  name: string;
  /** The entry paid tier being priced. */
  tier: string;
  /** Compact label for the pricing-page chart axis. */
  short: string;
  usdPerMonth: number;
  /** Bundled brand mark, if the icon set ships one. */
  logo?: string;
  /** Vendor page the list price was read from. */
  source: string;
};

export const COMPETITOR_TOOLS: CompetitorTool[] = [
  {
    key: "copilot",
    name: "GitHub Copilot",
    tier: "Pro",
    short: "Copilot",
    usdPerMonth: 10,
    logo: copilotLogo,
    source: "github.com/features/copilot/plans",
  },
  {
    key: "cursor",
    name: "Cursor",
    tier: "Pro",
    short: "Cursor",
    usdPerMonth: 20,
    logo: cursorLogo,
    source: "cursor.com/pricing",
  },
  {
    key: "windsurf",
    name: "Windsurf",
    tier: "Pro",
    short: "Windsurf",
    usdPerMonth: 20,
    logo: windsurfLogo,
    source: "windsurf.com/pricing",
  },
  {
    key: "claude",
    name: "Claude Code",
    tier: "Claude Pro",
    short: "Claude",
    usdPerMonth: 20,
    logo: claudeLogo,
    source: "claude.com/pricing",
  },
  {
    key: "replit",
    name: "Replit",
    tier: "Core",
    short: "Replit",
    usdPerMonth: 20,
    logo: replitLogo,
    source: "replit.com/pricing",
  },
  {
    key: "lovable",
    name: "Lovable",
    tier: "Pro",
    short: "Lovable",
    usdPerMonth: 25,
    logo: lovableLogo,
    source: "lovable.dev/pricing",
  },
  {
    key: "v0",
    name: "v0",
    tier: "Plus",
    short: "v0",
    usdPerMonth: 30,
    logo: v0Logo,
    source: "v0.app/pricing",
  },
];

/** Rupees for a USD list price at `USD_INR`. */
export function usdToInr(usd: number): number {
  return Math.round(usd * USD_INR);
}
