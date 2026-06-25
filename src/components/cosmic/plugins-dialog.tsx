import { useMemo, useState } from "react";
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
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type Plugin = {
  id: string;
  name: string;
  desc: string;
  category: string;
  icon: LucideIcon;
  tint: string; // tailwind text color token-safe via inline style
  popular?: boolean;
};

const PLUGINS: Plugin[] = [
  { id: "supabase", name: "Supabase", desc: "Postgres database, auth & storage", category: "Database", icon: Database, tint: "oklch(0.72 0.17 155)", popular: true },
  { id: "stripe", name: "Stripe", desc: "Accept payments & subscriptions", category: "Payments", icon: CreditCard, tint: "oklch(0.65 0.2 285)", popular: true },
  { id: "google", name: "Google", desc: "Sign-in, Sheets, Drive & Calendar", category: "Productivity", icon: Cloud, tint: "oklch(0.7 0.17 250)", popular: true },
  { id: "microsoft", name: "Microsoft 365", desc: "Outlook, Teams, OneDrive & Excel", category: "Productivity", icon: Cloud, tint: "oklch(0.68 0.16 235)" },
  { id: "resend", name: "Email (Resend)", desc: "Transactional & marketing email", category: "Email", icon: Mail, tint: "oklch(0.7 0.16 30)", popular: true },
  { id: "slack", name: "Slack", desc: "Send messages & notifications", category: "Communication", icon: Slack, tint: "oklch(0.68 0.18 330)" },
  { id: "openai", name: "AI Models", desc: "GPT, Gemini & Claude generations", category: "AI", icon: Bot, tint: "oklch(0.75 0.15 170)", popular: true },
  { id: "github", name: "GitHub", desc: "Sync code & deployments", category: "Developer", icon: Github, tint: "oklch(0.8 0.02 286)" },
  { id: "notion", name: "Notion", desc: "Use docs & databases as content", category: "Productivity", icon: FileText, tint: "oklch(0.85 0.01 286)" },
  { id: "calendar", name: "Calendar", desc: "Bookings & scheduling", category: "Productivity", icon: Calendar, tint: "oklch(0.7 0.17 25)" },
  { id: "shopify", name: "Shopify", desc: "Products, carts & checkout", category: "Commerce", icon: ShoppingCart, tint: "oklch(0.78 0.16 140)" },
  { id: "analytics", name: "Analytics", desc: "Track visitors & conversions", category: "Analytics", icon: BarChart3, tint: "oklch(0.7 0.18 60)" },
  { id: "search-console", name: "Search Console", desc: "Indexing & search performance", category: "Analytics", icon: Search, tint: "oklch(0.72 0.16 250)" },
  { id: "twilio", name: "Twilio", desc: "SMS & WhatsApp messaging", category: "Communication", icon: MessageSquare, tint: "oklch(0.66 0.2 15)" },
];

const CATEGORIES = ["All", "Database", "Payments", "AI", "Email", "Productivity", "Communication", "Commerce", "Analytics", "Developer"];

export function PluginsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [connected, setConnected] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLUGINS.filter((p) => {
      const matchesCat = cat === "All" || p.category === cat;
      const matchesQ = !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [query, cat]);

  function toggle(p: Plugin) {
    setConnected((prev) => {
      const next = { ...prev, [p.id]: !prev[p.id] };
      if (next[p.id]) toast.success(`${p.name} connected`, { description: "Available to your agent on the next build." });
      else toast(`${p.name} disconnected`);
      return next;
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-border/60 px-5 py-4 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-xl">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-cosmic text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            Plugins & Integrations
          </DialogTitle>
          <DialogDescription>
            Connect data sources, payments, AI and more so your agent can build with them.
          </DialogDescription>
        </DialogHeader>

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
                    className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/50 p-3 backdrop-blur transition-colors hover:border-primary/40"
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
                    <button
                      onClick={() => toggle(p)}
                      className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                        isOn
                          ? "bg-accent/15 text-accent"
                          : "bg-gradient-cosmic text-white hover:opacity-90"
                      }`}
                      aria-label={`${isOn ? "Disconnect" : "Connect"} ${p.name}`}
                    >
                      {isOn ? <><Check className="h-3.5 w-3.5" /> Added</> : <><Plus className="h-3.5 w-3.5" /> Add</>}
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
      </DialogContent>
    </Dialog>
  );
}
