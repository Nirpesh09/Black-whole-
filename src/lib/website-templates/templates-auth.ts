/* Hand-maintained template — NOT generated like the other template files.
 * The prompt is the canonical sign-in brief from ../site-auth-brief, so the
 * template and the Tools → Login "Add sign-in to this site" action always
 * teach the agent the same Supabase-auth pattern. */
import type { WebsiteTemplate } from "./types";
import { SITE_WITH_SIGNIN_TEMPLATE_PROMPT } from "../site-auth-brief";

export const TEMPLATES_AUTH: WebsiteTemplate[] = [
  { id: "memberbase", name: "Memberbase", category: "saas", tagline: "A complete website with working user sign-in",
    prompt: SITE_WITH_SIGNIN_TEMPLATE_PROMPT,
    palette: { bg: "#0a0a0a", accent: "#e5e5e5", accent2: "#737373", dark: true },
    layout: "hero-split" },
];
