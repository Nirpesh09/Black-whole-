import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Shuffle } from "lucide-react";
import { EASE, rise, stagger } from "./studio-motion";

type Suggestion = {
  id: string;
  label: string;
  prompt: string;
  dot: string;
};

/**
 * Starting points, Emergent-style: one quiet line of copy, a shuffle, and
 * five pills. Every pill writes a real brief into the composer — never a
 * dead-end template page.
 */
const POOL: Suggestion[] = [
  {
    id: "saas",
    label: "Landing page for a dev-tools startup",
    prompt:
      "Build a landing page for a developer-tooling startup called Parallax. Dark, precise, engineering-flavoured. Sticky nav, a hero with a live terminal demo, a three-tier pricing table, an FAQ accordion, and a footer with docs and status links. Responsive and fast.",
    dot: "#38d9f5",
  },
  {
    id: "yoga",
    label: "Class scheduler for a yoga studio",
    prompt:
      "Build a class scheduler for a yoga studio. Weekly timetable, class detail cards with instructor and level, a booking form with validation, and a calm, airy design. Mobile-first.",
    dot: "#a3e635",
  },
  {
    id: "cafe",
    label: "Digital menu for a coffee shop",
    prompt:
      "Build a digital menu site for a specialty coffee shop. Warm, tactile design. Menu split by drinks and food, item detail with allergens, opening hours, and a map. Mobile-first.",
    dot: "#ffc46b",
  },
  {
    id: "gallery",
    label: "Client gallery for a wedding photographer",
    prompt:
      "Build a client gallery site for a wedding photographer. Full-bleed photo grid, album pages with lightbox, a favourites list the client can share back, and a password-protected collection view. Elegant, quiet typography.",
    dot: "#a78bfa",
  },
  {
    id: "loyalty",
    label: "Loyalty punch card for a coffee shop",
    prompt:
      "Build a digital loyalty punch card for a coffee shop. A visual card that fills per visit, QR check-in for the barista, a rewards history, and a dark, friendly design.",
    dot: "#ff6b8a",
  },
  {
    id: "directory",
    label: "Directory site for cafes in a city",
    prompt:
      "Build a directory site for independent cafes in a city. Searchable, filterable listings with photos, opening hours, and maps, a cafe detail page, and a submit-your-cafe form. Clean, editorial design.",
    dot: "#38d9f5",
  },
  {
    id: "portfolio",
    label: "Portfolio site for a product designer",
    prompt:
      "Build a portfolio site for an independent product designer. Large type, generous whitespace, smooth scroll-triggered reveals. Sections: intro, selected work with large case studies, about, and contact. Include a light and dark mode toggle.",
    dot: "#a78bfa",
  },
  {
    id: "booking",
    label: "Booking flow for a barbershop",
    prompt:
      "Build a booking flow for a barbershop. Pick a service, pick a barber, choose a date and time from a weekly calendar, then confirm. A summary panel that updates live, validation on every step, and a confirmation state with an add-to-calendar link.",
    dot: "#ff6b8a",
  },
];

const WINDOW = 5;

export type StudioSuggestionsProps = {
  onPick: (prompt: string) => void;
  disabled: boolean;
};

export function StudioSuggestions({ onPick, disabled }: StudioSuggestionsProps) {
  const [offset, setOffset] = useState(0);

  const visible = useMemo(
    () => Array.from({ length: WINDOW }, (_, i) => POOL[(offset + i) % POOL.length]),
    [offset],
  );

  return (
    <motion.div
      className="w-full"
      variants={stagger(0, 0.05)}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={rise} className="mb-3 flex items-center justify-center gap-2.5">
        <span className="text-[12.5px] text-[#5d707a]">
          Not sure where to start? Try these
        </span>
        <button
          type="button"
          aria-label="Shuffle suggestions"
          onClick={() => setOffset((n) => (n + WINDOW) % POOL.length)}
          className="grid h-6 w-6 place-items-center rounded-full text-[#66787f] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[#b7c7ce]"
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </motion.div>

      <motion.div
        variants={stagger(0.04, 0.06)}
        className="flex flex-wrap items-center justify-center gap-2"
      >
        {visible.map((item) => (
          <motion.button
            key={item.id}
            type="button"
            variants={rise}
            layout
            transition={{ duration: 0.4, ease: EASE }}
            disabled={disabled}
            onClick={() => onPick(item.prompt)}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.025] px-3.5 py-2 text-[12.5px] text-[#aebcc4] transition-all duration-300 hover:border-white/[0.16] hover:bg-white/[0.05] hover:text-[#e8f3f7] disabled:pointer-events-none disabled:opacity-50"
          >
            <span
              className="h-[7px] w-[7px] shrink-0 rounded-full"
              style={{ background: item.dot, boxShadow: `0 0 8px ${item.dot}66` }}
              aria-hidden="true"
            />
            {item.label}
          </motion.button>
        ))}
      </motion.div>
    </motion.div>
  );
}
