import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
/** What the user has actually connected. Client-safe: never includes tokens. */
export type ConnectionSnapshot = {
  github: { connected: boolean; username: string | null };
  stripe: boolean;
  notion: boolean;
  linear: boolean;
  /** The expanded catalog (user_integration_keys): provider id -> connected. */
  integrations: Record<string, boolean>;
  /** Telegram bridge link (telegram_links table). */
  telegram: { connected: boolean; username: string | null };
};

/**
 * The single source of truth the UI and the agent both read: which services
 * the signed-in user has ACTUALLY connected (one-click GitHub OAuth or a
 * verified BYOK key). Never returns tokens.
 */
export const getAgentConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getConnectionSnapshot } = await import("@/lib/agent-connections.server");
    return getConnectionSnapshot(context.userId);
  });

/* ---------------- shared, dependency-free detection helpers ---------------- */

export const CONNECTOR_META: Record<string, { label: string; emoji: string; action: string }> = {
  github: { label: "GitHub", emoji: "🐙", action: "sync or deploy this to a repo" },
  stripe: { label: "Stripe", emoji: "💳", action: "take live payments" },
  notion: { label: "Notion", emoji: "📝", action: "work with your Notion pages" },
  linear: { label: "Linear", emoji: "📐", action: "create or track Linear issues" },
  figma: { label: "Figma", emoji: "🎨", action: "import this design from Figma" },
  slack: { label: "Slack", emoji: "💬", action: "send these updates to your Slack channels" },
  airtable: { label: "Airtable", emoji: "🗂️", action: "pull this data from your Airtable base" },
  sanity: { label: "Sanity", emoji: "🧠", action: "manage this content in Sanity" },
  contentful: { label: "Contentful", emoji: "📦", action: "pull this content from Contentful" },
  resend: { label: "Resend", emoji: "📨", action: "send these emails via Resend" },
  mailgun: { label: "Mailgun", emoji: "✉️", action: "send these emails via Mailgun" },
  sendgrid: { label: "SendGrid", emoji: "📧", action: "send these emails via SendGrid" },
  mailchimp: { label: "Mailchimp", emoji: "🐵", action: "sync these subscribers to Mailchimp" },
  brevo: { label: "Brevo", emoji: "📬", action: "send this email campaign via Brevo" },
  klaviyo: { label: "Klaviyo", emoji: "🛍️", action: "wire this into your Klaviyo flows" },
  cal: { label: "Cal.com", emoji: "📅", action: "embed Cal.com booking on your site" },
  x: { label: "X (Twitter)", emoji: "𝕏", action: "post this to your X account" },
  discord: { label: "Discord", emoji: "🎮", action: "post this to your Discord server" },
  googlemaps: { label: "Google Maps", emoji: "🗺️", action: "add a real map with your Google Maps key" },
  cloudinary: { label: "Cloudinary", emoji: "🖼️", action: "store and optimize this media on Cloudinary" },
  bannerbear: { label: "Bannerbear", emoji: "🖼️", action: "auto-generate these social images" },
  mixpanel: { label: "Mixpanel", emoji: "📊", action: "add Mixpanel analytics events" },
  posthog: { label: "PostHog", emoji: "🐗", action: "add PostHog analytics events" },
  amplitude: { label: "Amplitude", emoji: "📈", action: "add Amplitude analytics events" },
  supabase: { label: "Supabase", emoji: "⚡", action: "connect this site to your own Supabase project" },
  clerk: { label: "Clerk", emoji: "🔐", action: "add Clerk authentication to this site" },
  gitlab: { label: "GitLab", emoji: "🦊", action: "work with your GitLab repository" },
  paypal: { label: "PayPal", emoji: "🅿️", action: "accept PayPal payments" },
  mailerlite: { label: "MailerLite", emoji: "📰", action: "sync subscribers to MailerLite" },
  screenshotone: { label: "ScreenshotOne", emoji: "📸", action: "capture live screenshots of pages" },
};

const NEEDS: { provider: string; words: RegExp }[] = [
  { provider: "github", words: /github|\brepos?\b|pull request/i },
  { provider: "stripe", words: /stripe|payment|checkout|subscription/i },
  { provider: "notion", words: /notion/i },
  { provider: "linear", words: /\blinear\b/i },
  { provider: "figma", words: /figma/i },
  { provider: "slack", words: /\bslack\b/i },
  { provider: "airtable", words: /airtable/i },
  { provider: "sanity", words: /\bsanity\b/i },
  { provider: "contentful", words: /contentful/i },
  { provider: "resend", words: /\bresend\b/i },
  { provider: "mailgun", words: /mailgun/i },
  { provider: "sendgrid", words: /sendgrid/i },
  { provider: "mailchimp", words: /mailchimp/i },
  { provider: "brevo", words: /\bbrevo\b|sendinblue/i },
  { provider: "klaviyo", words: /klaviyo/i },
  { provider: "mailerlite", words: /mailerlite/i },
  { provider: "cal", words: /cal\.com|calendly|book(ing)? (a )?(call|meeting|slot)/i },
  { provider: "x", words: /\btwitter\b|\bx\.com\b|post to x\b/i },
  { provider: "discord", words: /discord/i },
  { provider: "googlemaps", words: /google maps|embed a map|\bmaps?\b/i },
  { provider: "cloudinary", words: /cloudinary/i },
  { provider: "bannerbear", words: /bannerbear/i },
  { provider: "mixpanel", words: /mixpanel/i },
  { provider: "posthog", words: /posthog/i },
  { provider: "amplitude", words: /amplitude/i },
  { provider: "supabase", words: /\bsupabase\b/i },
  { provider: "clerk", words: /\bclerk\b/i },
  { provider: "gitlab", words: /gitlab/i },
  { provider: "paypal", words: /paypal/i },
  { provider: "screenshotone", words: /screenshots? of (the|a|any|each) (site|page|url)/i },
];

/** Which connectors a piece of run text (plan, tasks, replies) seems to need. */
export function detectConnectorNeeds(text: string): string[] {
  const found = new Set<string>();
  if (!text) return [];
  for (const n of NEEDS) if (n.words.test(text)) found.add(n.provider);
  return [...found];
}

/** Needs minus what the user already has connected. */
export function missingConnectors(text: string, snap: ConnectionSnapshot): string[] {
  return detectConnectorNeeds(text).filter((p) => {
    if (p === "github") return !snap.github.connected;
    if (p === "stripe") return !snap.stripe;
    if (p === "notion") return !snap.notion;
    if (p === "linear") return !snap.linear;
    // Expanded catalog: connected via user_integration_keys.
    return !snap.integrations?.[p];
  });
}
