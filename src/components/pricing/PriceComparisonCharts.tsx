"use client";
import { motion, useInView } from "motion/react";
import { useRef } from "react";

/**
 * How Black Whole's entry paid plan compares with the big coding platforms.
 *
 * Figures are the published entry-tier monthly list prices, checked
 * December 2026 (github.com/features/copilot/plans, cursor.com/pricing,
 * windsurf, v0.app/pricing, replit.com/pricing, bolt.new/pricing,
 * lovable.dev/pricing). They change often, so the footnote says so.
 * Black Whole charges ₹799, shown at an approximate ₹88 per dollar.
 */
const USD_PER_INR = 88;
const OURS = 799 / USD_PER_INR;

type Vendor = { name: string; usd: number; ours?: boolean; color: string };

const MONTHLY: Vendor[] = [
  { name: "Black Whole Pro", usd: OURS, ours: true, color: "#14532d" },
  { name: "GitHub Copilot Pro", usd: 10, color: "#6b7280" },
  { name: "Cursor Pro", usd: 20, color: "#6b7280" },
  { name: "Windsurf Pro", usd: 20, color: "#6b7280" },
  { name: "v0 Premium", usd: 20, color: "#6b7280" },
  { name: "Replit Core", usd: 20, color: "#6b7280" },
  { name: "Bolt Pro", usd: 25, color: "#6b7280" },
  { name: "Lovable Pro", usd: 25, color: "#6b7280" },
];

const LINES: { name: string; usd: number; color: string }[] = [
  { name: "Black Whole Pro", usd: OURS, color: "#14532d" },
  { name: "GitHub Copilot Pro", usd: 10, color: "#60a5fa" },
  { name: "Cursor Pro", usd: 20, color: "#a78bfa" },
  { name: "Lovable Pro", usd: 25, color: "#f472b6" },
];

const TEAM: Vendor[] = [
  {
    name: "Black Whole Premium ×5",
    usd: (1499 / USD_PER_INR) * 5,
    ours: true,
    color: "#14532d",
  },
  { name: "Copilot Pro ×5", usd: 50, color: "#6b7280" },
  { name: "Cursor Pro ×5", usd: 100, color: "#6b7280" },
  { name: "Lovable Pro ×5", usd: 125, color: "#6b7280" },
];

function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  return { ref, inView };
}

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5">
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-stone-600">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function Bars({ data, suffix = "/mo" }: { data: Vendor[]; suffix?: string }) {
  const { ref, inView } = useReveal();
  const max = Math.max(...data.map((d) => d.usd));
  return (
    <div ref={ref} className="space-y-2.5">
      {data.map((d, i) => (
        <div key={d.name} className="flex items-center gap-3">
          <span
            className={`w-40 shrink-0 truncate text-[11px] ${d.ours ? "font-semibold text-stone-900" : "text-stone-600"}`}
          >
            {d.name}
          </span>
          <div className="relative h-6 flex-1 overflow-hidden rounded-md bg-stone-100">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: inView ? `${(d.usd / max) * 100}%` : 0 }}
              transition={{ delay: i * 0.07, duration: 0.7, ease: "easeOut" }}
              className="h-full rounded-md"
              style={{
                background: d.ours ? "#14532d" : "#4b5563",
                opacity: d.ours ? 1 : 0.7,
              }}
            />
          </div>
          <span
            className={`w-16 shrink-0 text-right text-xs ${d.ours ? "font-semibold text-emerald-700" : "text-stone-600"}`}
          >
            ${d.usd.toFixed(0)}
            {suffix}
          </span>
        </div>
      ))}
    </div>
  );
}

function CumulativeLines() {
  const { ref, inView } = useReveal();
  const W = 460;
  const H = 190;
  const PAD = 8;
  const max = 300;
  const x = (month: number) => PAD + (month / 12) * (W - PAD * 2);
  const y = (usd: number) => H - PAD - (usd / max) * (H - PAD * 2);
  const path = (usd: number) => `M ${x(0)} ${y(0)} L ${x(12)} ${y(usd * 12)}`;

  return (
    <div ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Twelve-month cumulative cost at the entry paid tier"
      >
        {[0, 100, 200, 300].map((v) => (
          <g key={v}>
            <line
              x1={PAD}
              x2={W - PAD}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              strokeOpacity={0.12}
              strokeWidth={1}
            />
            <text x={PAD} y={y(v) - 3} fontSize={8} fill="currentColor" fillOpacity={0.45}>
              ${v}
            </text>
          </g>
        ))}
        {LINES.map((l, i) => (
          <motion.path
            key={l.name}
            d={path(l.usd)}
            fill="none"
            stroke={l.color}
            strokeWidth={l.name === "Black Whole Pro" ? 3 : 2}
            strokeLinecap="round"
            initial={{ pathLength: 0 } as never}
            animate={{ pathLength: inView ? 1 : 0 } as never}
            transition={{ delay: i * 0.12, duration: 1, ease: "easeInOut" }}
          />
        ))}
        <text
          x={W - PAD}
          y={H - 2}
          fontSize={8}
          fill="currentColor"
          fillOpacity={0.45}
          textAnchor="end"
        >
          12 months
        </text>
      </svg>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {LINES.map((l) => (
          <span key={l.name} className="flex items-center gap-1.5 text-[11px] text-stone-600">
            <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
            {l.name} · ${(l.usd * 12).toFixed(0)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PriceComparisonCharts() {
  return (
    <section className="mx-auto mt-16 max-w-6xl">
      <div className="mb-6 text-center">
        <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          What the same money buys elsewhere
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-stone-600">
          Entry paid plan, published list price, in US dollars per month. Black Whole charges ₹799
          for Pro and ₹1,499 for Premium — one-time, no auto-renew.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Monthly price" subtitle="Entry paid tier, USD per month">
          <Bars data={MONTHLY} />
        </Card>
        <Card title="First year of use" subtitle="Cumulative cost over 12 months">
          <CumulativeLines />
        </Card>
      </div>

      <div className="mt-4">
        <Card title="A team of five" subtitle="Monthly cost for five seats at the entry tier">
          <Bars data={TEAM} />
        </Card>
      </div>

      <p className="mx-auto mt-5 max-w-3xl text-center text-[11px] leading-5 text-stone-600">
        Competitor prices are the published entry-tier list prices in USD, checked December 2026
        (GitHub, Cursor, Windsurf, Vercel v0, Replit, Bolt, Lovable). They change often — check each
        vendor before relying on them. Black Whole prices are ₹799 (Pro) and ₹1,499 (Premium),
        one-time for one month; the dollar figures here are an approximate conversion at ₹88 per
        dollar, not a billed amount.
      </p>
    </section>
  );
}
