import { useMemo, useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Database,
  CreditCard,
  Mail,
  Github,
  Slack,
  Bot,
  Cloud,
  Calendar,
  ShoppingCart,
  BarChart3,
  FileText,
  MessageSquare,
  Search,
  Check,
  Plus,
  Sparkles,
  X,
  Settings2,
  KeyRound,
  ExternalLink,
  ChevronLeft,
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export type PluginField = {
  key: string;
  label: string;
  placeholder?: string;
  type?: "text" | "password";
};

export type Plugin = {
  id: string;
  name: string;
  desc: string;
  category: string;
  icon: LucideIcon;
  tint: string;
  popular?: boolean;
  promptHint: string; // injected into the AI prompt when connected
  fields?: PluginField[]; // configuration inputs (API keys, account ids, etc.)
  docsUrl?: string; // where to obtain the credentials
};

export const PLUGINS: Plugin[] = [
  {
    id: "supabase",
    name: "Supabase",
    desc: "Postgres database, auth & storage",
    category: "Database",
    icon: Database,
    tint: "oklch(0.72 0.17 155)",
    popular: true,
    promptHint: "Use Supabase for the database, authentication and storage. Include Supabase client initialization with environment variables VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
    docsUrl: "https://supabase.com/dashboard/project/_/settings/api",
    fields: [
      { key: "url", label: "Project URL", placeholder: "https://xxxx.supabase.co" },
      { key: "anonKey", label: "Anon / Public key", type: "password", placeholder: "eyJhbGci…" },
    ],
  },
  {
    id: "stripe",
    name: "Stripe",
    desc: "Accept payments & subscriptions",
    category: "Payments",
    icon: CreditCard,
    tint: "oklch(0.65 0.2 285)",
    popular: true,
    promptHint: "Integrate Stripe for payments. Use Stripe.js (stripe.com/js) for client-side checkout. Include a payment button and pricing section.",
    docsUrl: "https://dashboard.stripe.com/apikeys",
    fields: [
      { key: "publishableKey", label: "Publishable key", placeholder: "pk_live_…" },
      { key: "secretKey", label: "Secret key", type: "password", placeholder: "sk_live_…" },
    ],
  },
  {
    id: "google",
    name: "Google",
    desc: "Sign-in, Sheets, Drive & Calendar",
    category: "Productivity",
    icon: Cloud,
    tint: "oklch(0.7 0.17 250)",
    popular: true,
    promptHint: "Add Google OAuth sign-in using google-auth-library. Include a 'Sign in with Google' button styled per Google brand guidelines.",
    docsUrl: "https://console.cloud.google.com/apis/credentials",
    fields: [
      { key: "clientId", label: "OAuth Client ID", placeholder: "xxxx.apps.googleusercontent.com" },
      { key: "clientSecret", label: "Client secret", type: "password", placeholder: "GOCSPX-…" },
    ],
  },
  {
    id: "microsoft",
    name: "Microsoft 365",
    desc: "Outlook, Teams, OneDrive & Excel",
    category: "Productivity",
    icon: Cloud,
    tint: "oklch(0.68 0.16 235)",
    promptHint: "Integrate Microsoft 365 via Microsoft Graph API. Include Microsoft login button and show how to connect to Outlook or OneDrive.",
    docsUrl: "https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps",
    fields: [
      { key: "clientId", label: "Application (client) ID", placeholder: "00000000-0000-…" },
      { key: "tenantId", label: "Directory (tenant) ID", placeholder: "common" },
      { key: "clientSecret", label: "Client secret", type: "password", placeholder: "Value…" },
    ],
  },
  {
    id: "resend",
    name: "Email (Resend)",
    desc: "Transactional & marketing email",
    category: "Email",
    icon: Mail,
    tint: "oklch(0.7 0.16 30)",
    popular: true,
    promptHint: "Use Resend API (resend.com) for sending transactional emails. Include an email contact form that submits to a server function using the Resend SDK.",
    docsUrl: "https://resend.com/api-keys",
    fields: [
      { key: "apiKey", label: "API key", type: "password", placeholder: "re_…" },
      { key: "fromEmail", label: "From address", placeholder: "hello@yourdomain.com" },
    ],
  },
  {
    id: "slack",
    name: "Slack",
    desc: "Send messages & notifications",
    category: "Communication",
    icon: Slack,
    tint: "oklch(0.68 0.18 330)",
    promptHint: "Integrate Slack Webhooks for sending notifications. Include a notification trigger button that posts to a Slack channel via incoming webhook.",
    docsUrl: "https://api.slack.com/apps",
    fields: [
      { key: "webhookUrl", label: "Incoming webhook URL", type: "password", placeholder: "https://hooks.slack.com/services/…" },
    ],
  },
  {
    id: "openai",
    name: "AI Models",
    desc: "Fast, high-quality AI generations",
    category: "AI",
    icon: Bot,
    tint: "oklch(0.75 0.15 170)",
    popular: true,
    promptHint: "Integrate OpenAI API (or compatible AI SDK) for AI-powered features. Include a chat interface or content generation UI using streaming responses.",
    docsUrl: "https://platform.openai.com/api-keys",
    fields: [
      { key: "apiKey", label: "API key", type: "password", placeholder: "sk-…" },
      { key: "model", label: "Default model", placeholder: "gpt-4o-mini" },
    ],
  },
  {
    id: "github",
    name: "GitHub",
    desc: "Sync code & deployments",
    category: "Developer",
    icon: Github,
    tint: "oklch(0.8 0.02 286)",
    promptHint: "Integrate GitHub API (api.github.com) using a personal access token. Show repo stats, recent commits or a contribution graph.",
    docsUrl: "https://github.com/settings/tokens",
    fields: [
      { key: "token", label: "Personal access token", type: "password", placeholder: "ghp_…" },
      { key: "repo", label: "Repository (owner/name)", placeholder: "octocat/hello-world" },
    ],
  },
  {
    id: "notion",
    name: "Notion",
    desc: "Use docs & databases as content",
    category: "Productivity",
    icon: FileText,
    tint: "oklch(0.85 0.01 286)",
    promptHint: "Use Notion API (developers.notion.com) to fetch and display content from a Notion database. Include a card grid displaying Notion pages.",
    docsUrl: "https://www.notion.so/my-integrations",
    fields: [
      { key: "token", label: "Internal integration token", type: "password", placeholder: "secret_…" },
      { key: "databaseId", label: "Database ID", placeholder: "32-char id" },
    ],
  },
  {
    id: "calendar",
    name: "Calendar",
    desc: "Bookings & scheduling",
    category: "Productivity",
    icon: Calendar,
    tint: "oklch(0.7 0.17 25)",
    promptHint: "Add a booking/scheduling UI with a calendar date picker. Allow users to select time slots and submit booking requests.",
    docsUrl: "https://developers.google.com/calendar",
    fields: [
      { key: "apiKey", label: "Calendar API key", type: "password", placeholder: "AIza…" },
    ],
  },
  {
    id: "shopify",
    name: "Shopify",
    desc: "Products, carts & checkout",
    category: "Commerce",
    icon: ShoppingCart,
    tint: "oklch(0.78 0.16 140)",
    promptHint: "Integrate Shopify Storefront API for e-commerce. Show product listings, add-to-cart functionality, and a checkout flow using Buy SDK.",
    docsUrl: "https://www.shopify.com/partners",
    fields: [
      { key: "storeDomain", label: "Store domain", placeholder: "your-store.myshopify.com" },
      { key: "storefrontToken", label: "Storefront access token", type: "password", placeholder: "shpat_…" },
    ],
  },
  {
    id: "analytics",
    name: "Analytics",
    desc: "Track visitors & conversions",
    category: "Analytics",
    icon: BarChart3,
    tint: "oklch(0.7 0.18 60)",
    promptHint: "Add analytics tracking with Plausible or PostHog (lightweight, privacy-friendly). Include page view tracking and a simple analytics dashboard.",
    docsUrl: "https://posthog.com/docs/libraries/js",
    fields: [
      { key: "apiKey", label: "Project API key", type: "password", placeholder: "phc_…" },
      { key: "host", label: "Host", placeholder: "https://app.posthog.com" },
    ],
  },
  {
    id: "search-console",
    name: "Search Console",
    desc: "Indexing & search performance",
    category: "Analytics",
    icon: Search,
    tint: "oklch(0.72 0.16 250)",
    promptHint: "Include SEO best practices: sitemap.xml, robots.txt, meta tags, Open Graph, and structured data (JSON-LD) for better search indexing.",
    docsUrl: "https://search.google.com/search-console",
    fields: [
      { key: "verificationTag", label: "Verification meta content", placeholder: "google-site-verification value" },
    ],
  },
  {
    id: "twilio",
    name: "Twilio",
    desc: "SMS & WhatsApp messaging",
    category: "Communication",
    icon: MessageSquare,
    tint: "oklch(0.66 0.2 15)",
    promptHint: "Integrate Twilio for SMS notifications. Include a phone number input form and a button that sends an SMS message via Twilio API.",
    docsUrl: "https://console.twilio.com",
    fields: [
      { key: "accountSid", label: "Account SID", placeholder: "AC…" },
      { key: "authToken", label: "Auth token", type: "password", placeholder: "your auth token" },
      { key: "fromNumber", label: "From number", placeholder: "+1234567890" },
    ],
  },
];

const CATEGORIES = ["All", "Database", "Payments", "AI", "Email", "Productivity", "Communication", "Commerce", "Analytics", "Developer"];

const STORAGE_KEY = "cosmic_connected_plugins";

function loadConnected(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveConnected(v: Record<string, boolean>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v));
  } catch { /* ignore */ }
}

export function useConnectedPlugins() {
  const [connected, setConnected] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setConnected(loadConnected());
  }, []);

  const toggle = useCallback((id: string) => {
    setConnected((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (!next[id]) delete next[id];
      saveConnected(next);
      return next;
    });
  }, []);

  const connectedList = PLUGINS.filter((p) => connected[p.id]);

  return { connected, toggle, connectedList };
}

export function getConnectedPromptContext(connected: Record<string, boolean>): string {
  const plugins = PLUGINS.filter((p) => connected[p.id]);
  if (!plugins.length) return "";
  return `\n\n[Active integrations to use in the build:\n${plugins.map((p) => `- ${p.name}: ${p.promptHint}`).join("\n")}]`;
}

// ─── Per-plugin configuration (API keys / account ids) ───────────────────────
const CONFIG_KEY = "cosmic_plugin_config";

function loadAllConfig(): Record<string, Record<string, string>> {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAllConfig(v: Record<string, Record<string, string>>) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(v));
  } catch { /* ignore */ }
}

export function getPluginConfig(id: string): Record<string, string> {
  return loadAllConfig()[id] ?? {};
}

function PluginConfigForm({
  plugin,
  onBack,
  onSaved,
}: {
  plugin: Plugin;
  onBack: () => void;
  onSaved: () => void;
}) {
  const Icon = plugin.icon;
  const [values, setValues] = useState<Record<string, string>>(() => getPluginConfig(plugin.id));

  function save() {
    const all = loadAllConfig();
    all[plugin.id] = values;
    saveAllConfig(all);
    toast.success(`${plugin.name} settings saved`, {
      description: "Black Whole will wire these credentials into your next build.",
    });
    onSaved();
  }

  return (
    <div className="px-5 pb-6 pt-4 sm:px-6">
      <button
        onClick={onBack}
        className="mb-4 flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> All integrations
      </button>

      <div className="mb-5 flex items-center gap-3">
        <span
          className="grid h-11 w-11 place-items-center rounded-xl"
          style={{ backgroundColor: `color-mix(in oklab, ${plugin.tint} 18%, transparent)`, color: plugin.tint }}
        >
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h3 className="font-display text-lg font-semibold">{plugin.name}</h3>
          <p className="text-xs text-muted-foreground">{plugin.desc}</p>
        </div>
      </div>

      <div className="space-y-3">
        {(plugin.fields ?? []).map((f) => (
          <label key={f.key} className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <KeyRound className="h-3 w-3" /> {f.label}
            </span>
            <input
              type={f.type === "password" ? "password" : "text"}
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              placeholder={f.placeholder}
              autoComplete="off"
              className="w-full rounded-xl border border-border/60 bg-card/60 px-3 py-2.5 text-sm outline-none transition-colors focus:border-primary/50"
            />
          </label>
        ))}
        {(plugin.fields ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">This integration needs no extra configuration.</p>
        )}
      </div>

      {plugin.docsUrl && (
        <a
          href={plugin.docsUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1 text-xs text-accent hover:underline"
        >
          Where do I find these? <ExternalLink className="h-3 w-3" />
        </a>
      )}

      <div className="mt-5 flex gap-2">
        <button
          onClick={onBack}
          className="flex-1 rounded-xl border border-border/60 bg-card/40 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Cancel
        </button>
        <button
          onClick={save}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-cosmic py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Check className="h-4 w-4" /> Save & connect
        </button>
      </div>

      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        Stored locally in your browser. Keys are never shared until you build.
      </p>
    </div>
  );
}


export function PluginsDialog({
  open,
  onOpenChange,
  connected,
  onToggle,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  connected: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [configuring, setConfiguring] = useState<Plugin | null>(null);

  useEffect(() => {
    if (!open) setConfiguring(null);
  }, [open]);


  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLUGINS.filter((p) => {
      const matchesCat = cat === "All" || p.category === cat;
      const matchesQ = !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [query, cat]);

  function toggle(p: Plugin) {
    const isNowOn = !connected[p.id];
    // Connecting an integration that needs credentials → open its config form.
    if (isNowOn && (p.fields?.length ?? 0) > 0) {
      setConfiguring(p);
      return;
    }
    onToggle(p.id);
    if (isNowOn) {
      toast.success(`${p.name} connected`, {
        description: "Black Whole will use it in your next build.",
      });
    } else {
      toast(`${p.name} disconnected`);
    }
  }


  const connectedCount = Object.values(connected).filter(Boolean).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-border/60 px-5 py-4 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-cosmic text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            Plugins & Integrations
            {connectedCount > 0 && (
              <span className="ml-1 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-accent">
                {connectedCount} active
              </span>
            )}
          </DialogTitle>
          <DialogDescription>
            Connect integrations — type <code className="rounded bg-secondary px-1 py-0.5 text-xs">@name</code> in the prompt to reference them, or they'll be used automatically when connected.
          </DialogDescription>
        </DialogHeader>

        {configuring ? (
          <PluginConfigForm
            plugin={configuring}
            onBack={() => setConfiguring(null)}
            onSaved={() => {
              if (!connected[configuring.id]) onToggle(configuring.id);
              setConfiguring(null);
            }}
          />
        ) : (
        <>
        {/* Active chips */}
        {connectedCount > 0 && (

          <div className="flex flex-wrap gap-1.5 border-b border-border/40 px-5 py-2 sm:px-6">
            {PLUGINS.filter((p) => connected[p.id]).map((p) => {
              const Icon = p.icon;
              return (
                <motion.span
                  key={p.id}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className="flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 pl-2 pr-1 py-0.5 text-xs text-accent"
                >
                  <Icon className="h-3 w-3" />
                  {p.name}
                  <button
                    onClick={() => toggle(p)}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-accent/20"
                    aria-label={`Disconnect ${p.name}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </motion.span>
              );
            })}
          </div>
        )}

        {/* search + categories */}
        <div className="space-y-3 px-5 pb-3 pt-4 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search integrations…"
              className="w-full rounded-xl border border-border/60 bg-card/60 py-2.5 pl-9 pr-3 text-sm outline-none transition-colors focus:border-primary/50"
            />
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs transition-colors ${
                  cat === c
                    ? "border-primary/50 bg-primary/15 text-foreground"
                    : "border-border/60 bg-card/40 text-muted-foreground hover:text-foreground"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* grid */}
        <div className="max-h-[55vh] overflow-y-auto px-5 pb-6 sm:px-6">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {filtered.map((p, i) => {
                const isOn = !!connected[p.id];
                return (
                  <motion.div
                    layout
                    key={p.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.2, delay: Math.min(i * 0.02, 0.2) }}
                    className={`flex items-center gap-3 rounded-2xl border bg-card/50 p-3 backdrop-blur transition-colors ${
                      isOn ? "border-accent/40 bg-accent/5" : "border-border/60 hover:border-primary/40"
                    }`}
                  >
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                      style={{ backgroundColor: `color-mix(in oklab, ${p.tint} 18%, transparent)`, color: p.tint }}
                    >
                      <p.icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-medium">{p.name}</h3>
                        {p.popular && (
                          <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-accent">
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{p.desc}</p>
                    </div>
                    {isOn && (p.fields?.length ?? 0) > 0 && (
                      <button
                        onClick={() => setConfiguring(p)}
                        className="flex shrink-0 items-center justify-center rounded-lg border border-border/60 bg-card/40 p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                        aria-label={`Configure ${p.name}`}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => toggle(p)}
                      className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                        isOn
                          ? "bg-accent/15 text-accent hover:bg-destructive/10 hover:text-destructive"
                          : "bg-gradient-cosmic text-white hover:opacity-90"
                      }`}
                      aria-label={`${isOn ? "Disconnect" : "Connect"} ${p.name}`}
                    >
                      {isOn ? (
                        <><Check className="h-3.5 w-3.5" /> Connected</>
                      ) : (
                        <><Plus className="h-3.5 w-3.5" /> {(p.fields?.length ?? 0) > 0 ? "Configure" : "Add"}</>
                      )}
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
          {filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">No integrations match your search.</p>
          )}
        </div>
        </>
        )}

      </DialogContent>
    </Dialog>
  );
}
