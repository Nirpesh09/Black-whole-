import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Shuffle, Sparkles } from "lucide-react";
import { AnimatedButton } from "./AnimatedButton";
import { STUDIO_EASE, stagger, riseFast } from "./motion";

export type BlueprintSuggestion = {
  id: string;
  label: string;
  prompt: string;
  category: string;
  dotColor: string;
};

const SUGGESTIONS_POOL: BlueprintSuggestion[] = [
  {
    id: "saas",
    label: "Parallax · Developer tool landing page",
    category: "Landing Page",
    prompt:
      "Build a landing page for a developer-tooling startup called Parallax. Dark, precise, engineering-flavoured. Sticky nav, a hero with a live terminal demo, a three-tier pricing table, an FAQ accordion, and a footer with docs and status links. Responsive and fast.",
    dotColor: "#6366f1",
  },
  {
    id: "yoga",
    label: "Solstice · Yoga studio class scheduler",
    category: "Booking",
    prompt:
      "Build a class scheduler for a yoga studio. Weekly timetable, class detail cards with instructor and level, a booking form with validation, and a calm, airy design. Mobile-first.",
    dotColor: "#10b981",
  },
  {
    id: "analytics",
    label: "Pulse · Realtime SaaS metrics dashboard",
    category: "Dashboard",
    prompt:
      "Build a modern SaaS analytics dashboard with realtime ARR charts, churn gauges, user cohort retention matrix, filterable transactions table, and export buttons. Clean, executive-grade light design.",
    dotColor: "#0ea5e9",
  },
  {
    id: "cafe",
    label: "Roast & Pour · Artisan coffee menu & ordering",
    category: "E-Commerce",
    prompt:
      "Build a digital menu site for a specialty coffee shop. Warm, tactile design. Menu split by drinks and food, item detail with allergens, opening hours, and a map. Mobile-first.",
    dotColor: "#f59e0b",
  },
  {
    id: "portfolio",
    label: "Aura · Minimalist product designer portfolio",
    category: "Portfolio",
    prompt:
      "Build a portfolio site for an independent product designer. Large type, generous whitespace, smooth scroll-triggered reveals. Sections: intro, selected work with large case studies, about, and contact. Include interactive prototype embeds.",
    dotColor: "#8b5cf6",
  },
  {
    id: "gallery",
    label: "Lumina · Photography client gallery & proofing",
    category: "Media",
    prompt:
      "Build a client gallery site for a wedding photographer. Full-bleed photo grid, album pages with lightbox, a favourites list the client can share back, and a password-protected collection view. Elegant, quiet typography.",
    dotColor: "#ec4899",
  },
  {
    id: "crm",
    label: "Vektor · Lightweight sales pipeline tracker",
    category: "Productivity",
    prompt:
      "Build a lightweight sales pipeline CRM with drag-and-drop kanban deal stages, quick contact cards, deal size calculations, and activity history feed. Fast and frictionless.",
    dotColor: "#06b6d4",
  },
  {
    id: "booking",
    label: "Fade & Blade · Barbershop appointment flow",
    category: "Service",
    prompt:
      "Build a booking flow for a barbershop. Pick a service, pick a barber, choose a date and time from a weekly calendar, then confirm. A summary panel that updates live, validation on every step, and a confirmation state with an add-to-calendar link.",
    dotColor: "#ef4444",
  },
];

const WINDOW_SIZE = 5;

export interface SuggestionChipsProps {
  onPick: (prompt: string) => void;
  disabled?: boolean;
}

export function SuggestionChips({ onPick, disabled = false }: SuggestionChipsProps) {
  const [offset, setOffset] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const reduceMotion = useReducedMotion();

  const visibleSuggestions = useMemo(
    () => Array.from({ length: WINDOW_SIZE }, (_, i) => SUGGESTIONS_POOL[(offset + i) % SUGGESTIONS_POOL.length]!),
    [offset]
  );

  function handleShuffle() {
    setIsRotating(true);
    setOffset((prev) => (prev + WINDOW_SIZE) % SUGGESTIONS_POOL.length);
    setTimeout(() => setIsRotating(false), 500);
  }

  return (
    <div className="w-full max-w-[800px] mx-auto">
      {/* Header with Title and Shuffle Action */}
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          <span>Starting Blueprints</span>
        </div>

        <AnimatedButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleShuffle}
          disabled={disabled}
          className="text-slate-500 hover:text-slate-800 text-xs"
        >
          <motion.span
            animate={isRotating && !reduceMotion ? { rotate: 360 } : { rotate: 0 }}
            transition={{ duration: 0.5, ease: STUDIO_EASE }}
            className="inline-block"
          >
            <Shuffle className="h-3.5 w-3.5 mr-1" />
          </motion.span>
          <span>Shuffle ideas</span>
        </AnimatedButton>
      </div>

      {/* Suggestion Chips with FLIP layout animation */}
      <motion.div
        variants={stagger(0, 0.05)}
        initial="hidden"
        animate="show"
        className="flex flex-wrap items-center gap-2"
      >
        {visibleSuggestions.map((item) => (
          <motion.button
            key={item.id}
            layout={!reduceMotion}
            variants={riseFast}
            type="button"
            disabled={disabled}
            onClick={() => onPick(item.prompt)}
            whileHover={reduceMotion ? undefined : { y: -2, scale: 1.02 }}
            whileTap={reduceMotion ? undefined : { scale: 0.97 }}
            transition={{ duration: 0.35, ease: STUDIO_EASE }}
            className="group relative inline-flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white/90 px-3.5 py-1.5 text-[13px] font-medium text-slate-700 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.04)] backdrop-blur-md transition-all duration-200 hover:border-indigo-300 hover:bg-white hover:text-slate-900 hover:shadow-[0_4px_16px_-2px_rgba(99,102,241,0.12)] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
          >
            {/* Glowing Category Dot */}
            <span
              className="h-2 w-2 shrink-0 rounded-full transition-transform duration-200 group-hover:scale-125"
              style={{
                backgroundColor: item.dotColor,
                boxShadow: `0 0 8px ${item.dotColor}80`,
              }}
              aria-hidden="true"
            />
            <span className="truncate max-w-[280px] sm:max-w-none">{item.label}</span>
          </motion.button>
        ))}
      </motion.div>
    </div>
  );
}
