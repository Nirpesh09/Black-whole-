import { motion } from "framer-motion";
import { Briefcase, CalendarClock, LayoutTemplate, UtensilsCrossed } from "lucide-react";
import { EASE, rise, stagger } from "./studio-motion";

export type Blueprint = {
  id: string;
  name: string;
  summary: string;
  prompt: string;
  icon: typeof LayoutTemplate;
  accent: string;
};

/**
 * Starting points. Each one writes a genuinely detailed brief into the
 * composer rather than navigating away — the point is that the user always
 * lands on the prompt they can edit, never on a dead-end template page.
 */
export const BLUEPRINTS: Blueprint[] = [
  {
    id: "saas",
    name: "SaaS landing",
    summary: "Hero, pricing, features",
    prompt:
      "Build a landing page for a developer-tooling startup called Parallax. Dark, precise, engineering-flavoured. Include a sticky nav, a hero with a live terminal demo, a three-tier pricing table, an FAQ accordion, and a footer with docs and status links. Make it responsive and fast.",
    icon: LayoutTemplate,
    accent: "#38d9f5",
  },
  {
    id: "portfolio",
    name: "Portfolio",
    summary: "Case studies, motion",
    prompt:
      "Build a portfolio site for an independent product designer. Large type, generous whitespace, smooth scroll-triggered reveals. Sections: intro, selected work with large case studies, about, and a contact section. Include a light and dark mode toggle.",
    icon: Briefcase,
    accent: "#a78bfa",
  },
  {
    id: "restaurant",
    name: "Restaurant",
    summary: "Menu, hours, booking",
    prompt:
      "Build a site for a neighbourhood wood-fired pizzeria called Ember. Warm and tactile. Include a hero with the signature dish, a full menu split by course, opening hours, a map, and a reservation form that validates input. Mobile-first.",
    icon: UtensilsCrossed,
    accent: "#ffc46b",
  },
  {
    id: "booking",
    name: "Booking flow",
    summary: "Calendar, confirmations",
    prompt:
      "Build a booking flow for a barbershop. Pick a service, pick a barber, choose a date and time from a weekly calendar, then confirm. Include a summary panel that updates live, validation on every step, and a confirmation state with an add-to-calendar link.",
    icon: CalendarClock,
    accent: "#ff6b8a",
  },
];

export type StudioBlueprintsProps = {
  onPick: (prompt: string) => void;
  disabled: boolean;
};

export function StudioBlueprints({ onPick, disabled }: StudioBlueprintsProps) {
  return (
    <motion.div
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      variants={stagger(0, 0.06)}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
    >
      {BLUEPRINTS.map((blueprint) => {
        const Icon = blueprint.icon;
        return (
          <motion.button
            key={blueprint.id}
            type="button"
            variants={rise}
            disabled={disabled}
            onClick={() => onPick(blueprint.prompt)}
            className="studio-chip studio-sheen group flex items-start gap-3.5 p-4 text-left disabled:pointer-events-none disabled:opacity-50"
            style={{ ["--studio-ring-angle" as string]: "0deg" }}
          >
            <span
              className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
              style={{
                borderColor: `color-mix(in oklab, ${blueprint.accent} 30%, transparent)`,
                background: `color-mix(in oklab, ${blueprint.accent} 12%, transparent)`,
                boxShadow: `0 0 20px -6px ${blueprint.accent}`,
              }}
            >
              <Icon className="h-4 w-4" style={{ color: blueprint.accent }} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[#e8f3f7]">
                {blueprint.name}
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-[#6d818b]">
                {blueprint.summary}
              </span>
            </span>
            <span
              className="ml-auto mt-1 h-1.5 w-1.5 shrink-0 rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              style={{ background: blueprint.accent, boxShadow: `0 0 10px ${blueprint.accent}` }}
              aria-hidden="true"
            />
          </motion.button>
        );
      })}
    </motion.div>
  );
}
