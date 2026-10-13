/**
 * The Black Whole integration catalog — the same third-party services the
 * big AI builders (Lovable-style) offer, one place for the UI, the agent
 * awareness prompt, and chat suggestions.
 *
 * Every entry is a real external service (not owned by Black Whole). Auth:
 * - "oauth_live": true one-click OAuth (Black Hole's own OAuth app).
 * - "api_key":   connect with the service's API key / token, pasted once and
 *                stored encrypted (AES-256, user_integration_keys).
 */

export type IntegrationCategory =
  | "Code & Design"
  | "Content & Docs"
  | "Payments"
  | "Email & Marketing"
  | "Scheduling"
  | "Social & Chat"
  | "Maps & Media"
  | "Analytics"
  | "Data & Auth";

export type IntegrationDef = {
  id: string;
  name: string;
  desc: string;
  category: IntegrationCategory;
  /** simple-icons slug (cdn.simpleicons.org) — null = letter monogram */
  icon: string | null;
  /** brand hex (no #) for the CDN-rendered logo */
  color: string;
  kind: "oauth_live" | "api_key";
  keyUrl?: string;
  keyHint?: string;
};

export const INTEGRATIONS: IntegrationDef[] = [
  // ---- Code & Design ----
  {
    id: "github",
    name: "GitHub",
    desc: "Push code, open pull requests, sync repos.",
    category: "Code & Design",
    icon: "github",
    color: "181717",
    kind: "oauth_live",
  },
  {
    id: "figma",
    name: "Figma",
    desc: "Import designs and turn frames into real pages.",
    category: "Code & Design",
    icon: "figma",
    color: "F24E1E",
    kind: "api_key",
    keyUrl: "https://www.figma.com/developers/api#access-tokens",
    keyHint: "Figma → Settings → Personal access tokens → Generate new token",
  },
  {
    id: "gitlab",
    name: "GitLab",
    desc: "Work with your GitLab repositories.",
    category: "Code & Design",
    icon: "gitlab",
    color: "FC6D26",
    kind: "api_key",
    keyUrl: "https://gitlab.com/-/user_settings/personal_access_tokens",
    keyHint: "Create a token with read_repository + write_repository scopes",
  },
  // ---- Content & Docs ----
  {
    id: "notion",
    name: "Notion",
    desc: "Read and write pages and databases as site content.",
    category: "Content & Docs",
    icon: "notion",
    color: "000000",
    kind: "api_key",
    keyUrl: "https://www.notion.so/my-account/integrations",
    keyHint: "Create an integration and copy the Internal Integration Secret",
  },
  {
    id: "airtable",
    name: "Airtable",
    desc: "Pull structured data from your bases.",
    category: "Content & Docs",
    icon: "airtable",
    color: "18BFFF",
    kind: "api_key",
    keyUrl: "https://airtable.com/create/tokens",
    keyHint: "Create a personal access token with data.records:read scope",
  },
  {
    id: "sanity",
    name: "Sanity",
    desc: "Headless CMS content for your site.",
    category: "Content & Docs",
    icon: "sanity",
    color: "F03E92",
    kind: "api_key",
    keyUrl: "https://www.sanity.io/manage/personal-access-tokens",
    keyHint: "Create a personal access token with Editor rights",
  },
  {
    id: "contentful",
    name: "Contentful",
    desc: "Manage entries in your Contentful space.",
    category: "Content & Docs",
    icon: "contentful",
    color: "2478CC",
    kind: "api_key",
    keyUrl: "https://app.contentful.com/spaces/",
    keyHint: "Settings → API keys → copy the Content Delivery/Management token",
  },
  // ---- Payments ----
  {
    id: "stripe",
    name: "Stripe",
    desc: "Checkout, subscriptions and payment flows.",
    category: "Payments",
    icon: "stripe",
    color: "635BFF",
    kind: "api_key",
    keyUrl: "https://dashboard.stripe.com/apikeys",
    keyHint: "Use your Secret key (starts with sk_)",
  },
  {
    id: "paypal",
    name: "PayPal",
    desc: "Accept PayPal payments on your site.",
    category: "Payments",
    icon: "paypal",
    color: "00457C",
    kind: "api_key",
    keyUrl: "https://developer.paypal.com/dashboard/applications",
    keyHint: "Copy the client ID and secret from your REST app",
  },
  // ---- Email & Marketing ----
  {
    id: "resend",
    name: "Resend",
    desc: "Send transactional email from your site.",
    category: "Email & Marketing",
    icon: "resend",
    color: "000000",
    kind: "api_key",
    keyUrl: "https://resend.com/api-keys",
    keyHint: "Copy an API key (starts with re_)",
  },
  {
    id: "brevo",
    name: "Brevo",
    desc: "Email campaigns and transactional sends.",
    category: "Email & Marketing",
    icon: "brevo",
    color: "0B996E",
    kind: "api_key",
    keyUrl: "https://app.brevo.com/settings/keys/api",
    keyHint: "SMTP & API → API Keys → Generate new key",
  },
  {
    id: "mailgun",
    name: "Mailgun",
    desc: "Powerful transactional email API.",
    category: "Email & Marketing",
    icon: "mailgun",
    color: "F06B66",
    kind: "api_key",
    keyUrl: "https://app.mailgun.com/app/account/security/api_keys",
    keyHint: "Copy the private API key",
  },
  {
    id: "mailchimp",
    name: "Mailchimp",
    desc: "Sync subscribers and send campaigns.",
    category: "Email & Marketing",
    icon: "mailchimp",
    color: "FFE01B",
    kind: "api_key",
    keyUrl: "https://us1.admin.mailchimp.com/account/api/",
    keyHint: "API keys → Create A Key",
  },
  {
    id: "sendgrid",
    name: "SendGrid",
    desc: "Email delivery and templates.",
    category: "Email & Marketing",
    icon: "sendgrid",
    color: "439FB6",
    kind: "api_key",
    keyUrl: "https://app.sendgrid.com/settings/api_keys",
    keyHint: "Create a Full Access API key (starts with SG.)",
  },
  {
    id: "mailerlite",
    name: "MailerLite",
    desc: "Newsletters and subscriber groups.",
    category: "Email & Marketing",
    icon: "mailerlite",
    color: "00A4E6",
    kind: "api_key",
    keyUrl: "https://app.mailerlite.com/integrations/api/",
    keyHint: "Copy the API key (starts with ey...)",
  },
  {
    id: "klaviyo",
    name: "Klaviyo",
    desc: "Ecommerce marketing automation.",
    category: "Email & Marketing",
    icon: "klaviyo",
    color: "000000",
    kind: "api_key",
    keyUrl: "https://www.klaviyo.com/settings/account/api-keys",
    keyHint: "Create a Private API key",
  },
  // ---- Scheduling ----
  {
    id: "cal",
    name: "Cal.com",
    desc: "Embed booking and scheduling flows.",
    category: "Scheduling",
    icon: null,
    color: "292929",
    kind: "api_key",
    keyUrl: "https://app.cal.dev/settings/developer/api-keys",
    keyHint: "Create an API key (Cal.com v2)",
  },
  // ---- Social & Chat ----
  {
    id: "slack",
    name: "Slack",
    desc: "Post updates and alerts to your channels.",
    category: "Social & Chat",
    icon: "slack",
    color: "4A154B",
    kind: "api_key",
    keyUrl: "https://api.slack.com/apps",
    keyHint: "Create an app, add chat:write, install it, copy the Bot (xoxb-) token",
  },
  {
    id: "x",
    name: "X (Twitter)",
    desc: "Post to your X account from builds.",
    category: "Social & Chat",
    icon: "x",
    color: "000000",
    kind: "api_key",
    keyUrl: "https://developer.x.com/en/portal/dashboard",
    keyHint: "Copy the Bearer token from your app",
  },
  {
    id: "discord",
    name: "Discord",
    desc: "Send build updates to your servers.",
    category: "Social & Chat",
    icon: "discord",
    color: "5865F2",
    kind: "api_key",
    keyUrl: "https://discord.com/developers/applications",
    keyHint: "Create an app → Bot → copy the token",
  },
  // ---- Maps & Media ----
  {
    id: "googlemaps",
    name: "Google Maps",
    desc: "Maps, places and geocoding.",
    category: "Maps & Media",
    icon: "googlemaps",
    color: "4285F4",
    kind: "api_key",
    keyUrl: "https://console.cloud.google.com/apis/credentials",
    keyHint: "Create an API key with Maps JavaScript + Geocoding enabled",
  },
  {
    id: "cloudinary",
    name: "Cloudinary",
    desc: "Upload, transform and serve media.",
    category: "Maps & Media",
    icon: "cloudinary",
    color: "3448C5",
    kind: "api_key",
    keyUrl: "https://console.cloudinary.com/settings/api-keys",
    keyHint: "Copy the API key and secret",
  },
  {
    id: "bannerbear",
    name: "Bannerbear",
    desc: "Auto-generate social media images.",
    category: "Maps & Media",
    icon: null,
    color: "6366F1",
    kind: "api_key",
    keyUrl: "https://app.bannerbear.com/dashboard/-/projects",
    keyHint: "Project settings → API key",
  },
  {
    id: "screenshotone",
    name: "ScreenshotOne",
    desc: "Screenshot any URL programmatically.",
    category: "Maps & Media",
    icon: null,
    color: "111827",
    kind: "api_key",
    keyUrl: "https://screenshotone.com/dashboard/",
    keyHint: "Copy your access key",
  },
  // ---- Analytics ----
  {
    id: "mixpanel",
    name: "Mixpanel",
    desc: "Product analytics events.",
    category: "Analytics",
    icon: "mixpanel",
    color: "7856FF",
    kind: "api_key",
    keyUrl: "https://mixpanel.com/settings/project/",
    keyHint: "Project Settings → Access Keys",
  },
  {
    id: "posthog",
    name: "PostHog",
    desc: "Analytics, funnels and feature flags.",
    category: "Analytics",
    icon: "posthog",
    color: "F54E66",
    kind: "api_key",
    keyUrl: "https://us.posthog.com/settings/project-details",
    keyHint: "Copy your project API key (starts with phc_)",
  },
  {
    id: "amplitude",
    name: "Amplitude",
    desc: "Product analytics and cohorts.",
    category: "Analytics",
    icon: "amplitude",
    color: "2443FF",
    kind: "api_key",
    keyUrl: "https://analytics.amplitude.com/settings/projects",
    keyHint: "Copy the project API key",
  },
  // ---- Data & Auth ----
  {
    id: "supabase",
    name: "Supabase",
    desc: "Use your own Supabase project for data.",
    category: "Data & Auth",
    icon: "supabase",
    color: "3FCF8E",
    kind: "api_key",
    keyUrl: "https://supabase.com/dashboard/project/_/settings/api",
    keyHint: "Copy the service_role key (starts with eyJ...)",
  },
  {
    id: "clerk",
    name: "Clerk",
    desc: "Drop-in auth for your built site.",
    category: "Data & Auth",
    icon: "clerk",
    color: "6C47FF",
    kind: "api_key",
    keyUrl: "https://dashboard.clerk.com/last-active",
    keyHint: "Copy the Secret key (starts with sk_)",
  },
  {
    id: "linear",
    name: "Linear",
    desc: "Create and track issues from builds.",
    category: "Code & Design",
    icon: "linear",
    color: "5E6AD2",
    kind: "api_key",
    keyUrl: "https://linear.app/settings/api",
    keyHint: "Create a Personal API key",
  },
];

export const INTEGRATION_CATEGORIES: IntegrationCategory[] = [
  "Code & Design",
  "Content & Docs",
  "Payments",
  "Email & Marketing",
  "Scheduling",
  "Social & Chat",
  "Maps & Media",
  "Analytics",
  "Data & Auth",
];

export const integrationById = (id: string): IntegrationDef | undefined =>
  INTEGRATIONS.find((i) => i.id === id);

export const integrationLogoUrl = (i: IntegrationDef): string | null =>
  i.icon ? `https://cdn.simpleicons.org/${i.icon}/${i.color}` : null;
