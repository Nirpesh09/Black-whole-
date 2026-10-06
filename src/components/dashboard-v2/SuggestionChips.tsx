import { useMemo, useState, useEffect } from "react";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import type { Variants } from "framer-motion";
import { Shuffle, Sparkles } from "lucide-react";
import { AnimatedButton } from "./AnimatedButton";
import { STUDIO_EASE } from "./motion";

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
  const [isShuffling, setIsShuffling] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  const visibleSuggestions = useMemo(
    () => Array.from({ length: WINDOW_SIZE }, (_, i) => SUGGESTIONS_POOL[(offset + i) % SUGGESTIONS_POOL.length]!),
    [offset]
  );

  function handleShuffle() {
    setIsRotating(true);
    setIsShuffling(true);
    setOffset((prev) => (prev + WINDOW_SIZE) % SUGGESTIONS_POOL.length);
    setTimeout(() => setIsRotating(false), 600);
    setTimeout(() => setIsShuffling(false), 400);
  }

  function handlePick(item: BlueprintSuggestion) {
    if (disabled) return;
    setSelectedId(item.id);
    setTimeout(() => {
      onPick(item.prompt);
      setSelectedId(null);
    }, 400);
  }

  return (
    <div className="w-full max-w-[800px] mx-auto relative">
      {/* Shimmer Flash on Shuffle */}
      <AnimatePresence>
        {isShuffling && !reduceMotion && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 z-0 bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none rounded-2xl blur-md"
          />
        )}
      </AnimatePresence>

      {/* Header with Title and Shuffle Action */}
      <div className="mb-3 flex items-center justify-between px-1 relative z-10">
        <motion.div 
          initial={{ letterSpacing: "0.15em", opacity: 0 }}
          animate={{ letterSpacing: "0.12em", opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500"
        >
          <motion.div
            animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          </motion.div>
          <span>Starting Blueprints</span>
        </motion.div>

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
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="inline-block origin-center"
          >
            <Shuffle className="h-3.5 w-3.5 mr-1" />
          </motion.span>
          <span>Shuffle ideas</span>
        </AnimatedButton>
      </div>

      {/* Suggestion Chips */}
      <motion.div className="flex flex-wrap items-center gap-2 relative z-10">
        <AnimatePresence mode="popLayout">
          {visibleSuggestions.map((item, i) => {
            const isSelected = selectedId === item.id;

            return (
                <motion.button
                key={`${item.id}-${offset}`} // Force re-render on offset change for enter/exit
                layout={!reduceMotion}
                custom={i}
                initial={reduceMotion ? { opacity: 0 } : "initial"}
                animate={reduceMotion ? { opacity: 1 } : "animate"}
                exit={reduceMotion ? { opacity: 0 } : "exit"}
                variants={{
                  initial: { y: 12, opacity: 0, scale: 0.95, filter: "blur(2px)" },
                  animate: { y: 0, opacity: 1, scale: isSelected ? 0.95 : 1, filter: "blur(0px)" },
                  exit: {
                    opacity: 0,
                    scale: 0.8,
                    x: (Math.random() - 0.5) * 60,
                    y: -8 + (Math.random() - 0.5) * 40,
                    rotate: (Math.random() - 0.5) * 30,
                    filter: "blur(2px)",
                    transition: { duration: 0.3, ease: "easeIn" }
                  },
                  hover: { y: -4, scale: 1.02 }
                }}
                transition={{ 
                  duration: 0.4, 
                  delay: isSelected ? 0 : i * 0.06, 
                  ease: STUDIO_EASE 
                }}
                type="button"
                disabled={disabled}
                onClick={() => handlePick(item)}
                whileHover={reduceMotion ? undefined : "hover"}
                whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                className="group relative inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm transition-colors duration-200 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
              >
                {/* Gradient Border on Hover */}
                <div className="absolute inset-[-1px] rounded-full bg-gradient-to-r from-indigo-300 via-purple-300 to-pink-300 opacity-0 group-hover:opacity-100 transition-opacity duration-300 -z-10 [mask-image:linear-gradient(#fff,#fff)_content-box,linear-gradient(#fff,#fff)] [mask-composite:exclude] p-[1px]" />
                <div className="absolute inset-0 rounded-full bg-white -z-10" />

                {/* Selection Ripple */}
                <AnimatePresence>
                  {isSelected && !reduceMotion && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0.6 }}
                      animate={{ scale: 1.5, opacity: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      className="absolute inset-0 rounded-full border-2 pointer-events-none"
                      style={{ borderColor: item.dotColor }}
                    />
                  )}
                </AnimatePresence>

                {/* Floating Category Label */}
                <div className="absolute -top-9 left-1/2 -translate-x-1/2 pointer-events-none rounded bg-slate-800 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300 z-20">
                  {item.category}
                  {/* Tooltip triangle */}
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-slate-800" />
                </div>

                {/* Glowing Category Dot */}
                <Dot color={item.dotColor} reduceMotion={reduceMotion} />

                <span className="truncate max-w-[280px] sm:max-w-none">{item.label}</span>
                
                {/* Tiny arrow/sparkle on hover */}
                <motion.span 
                  variants={{
                    initial: { opacity: 0, width: 0, marginLeft: -8, scale: 0.5 },
                    hover: { opacity: 1, width: "auto", marginLeft: 0, scale: 1 }
                  }}
                  className="text-indigo-400 overflow-hidden flex items-center"
                >
                  ✦
                </motion.span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

const dotVariants: Variants = {
  initial: (color: string) => ({
    scale: [1, 1.3, 1],
    boxShadow: [`0 0 4px ${color}40`, `0 0 12px ${color}B0`, `0 0 4px ${color}40`],
    transition: { duration: 3, repeat: Infinity, ease: "easeInOut" }
  }),
  hover: (color: string) => ({
    scale: [1.3, 1.6, 1.3],
    boxShadow: [`0 0 8px ${color}80`, `0 0 16px ${color}`, `0 0 8px ${color}80`],
    transition: { duration: 0.8, repeat: Infinity, ease: "easeInOut" }
  })
};

function Dot({ color, reduceMotion }: { color: string; reduceMotion: boolean | null }) {
  const phase = useMemo(() => Math.random() * 3, []);
  
  if (reduceMotion) {
    return (
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
    );
  }

  return (
    <motion.span
      className="h-2 w-2 shrink-0 rounded-full relative z-10"
      style={{ backgroundColor: color }}
      custom={color}
      variants={dotVariants}
      initial="initial"
      animate="initial"
      whileHover="hover"
      aria-hidden="true"
    />
  );
}
