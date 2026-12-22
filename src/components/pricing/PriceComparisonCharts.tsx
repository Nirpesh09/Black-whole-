"use client";
import { motion, useInView } from "motion/react";
import { useRef } from "react";
import { Check } from "lucide-react";
import { COMPETITOR_TOOLS, PRICES_CHECKED_ON, USD_INR, usdToInr } from "@/lib/competitor-pricing";
import { PLAN_BUILD_ALLOTMENTS, planById } from "@/lib/plans";

/**
 * Black Whole Pro next to the entry paid plan of the big coding tools.
 *
 * Everything is shown in rupees for one month at list price: our price is
 * the real checkout price from the plan catalogue, competitor prices come
 * only from src/lib/competitor-pricing.ts (vendor list price in USD,
 * converted at its stated rate). No number is typed into this file.
 */
const inr = new Intl.NumberFormat("en-IN");
const rupees = (n: number) => `₹${inr.format(Math.round(n))}`;

type Row = {
  key: string;
  name: string;
  tier: string;
  inr: number;
  usd?: number;
  logo?: string;
  ours?: boolean;
};

const PRO = planById("pro");
const OURS: Row = {
  key: "blackwhole",
  name: "Black Whole",
  tier: PRO.name,
  inr: PRO.inr,
  ours: true,
};

const ROWS: Row[] = [
  OURS,
  ...COMPETITOR_TOOLS.map((t) => ({
    key: t.key,
    name: t.name,
    tier: t.tier,
    inr: usdToInr(t.usdPerMonth),
    usd: t.usdPerMonth,
    ...(t.logo ? { logo: t.logo } : {}),
  })),
].sort((a, b) => a.inr - b.inr);

const LINE_COLORS: Record<string, string> = {
  blackwhole: "#14532d",
  copilot: "#2563eb",
  cursor: "#7c3aed",
  lovable: "#db2777",
};
const LINES = ROWS.filter((r) => r.key in LINE_COLORS);

const BENEFITS = [
  `${PLAN_BUILD_ALLOTMENTS["pro"] ?? 0} build credits every month`,
  "Card: monthly renewal; UPI: one month once",
  "Unlimited websites, published for you",
  "Your own custom domain",
  "Black Whole Agent and Superagent",
  "Visitor analytics for your sites",
  "Top-up credits that never expire",
  "A free plan to try before paying",
];

function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  return { ref, inView };
}

function Mark({ row }: { row: Row }) {
  if (row.ours) {
    return <span aria-hidden className="h-5 w-5 shrink-0 rounded-md bg-emerald-900" />;
  }
  return row.logo ? (
    <img src={row.logo} alt="" width={20} height={20} loading="lazy" className="h-5 w-5 shrink-0" />
  ) : (
    <span aria-hidden className="h-5 w-5 shrink-0 rounded-md bg-stone-300" />
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-stone-600">{subtitle}</p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

function MonthlyBars() {
  const { ref, inView } = useReveal();
  const max = Math.max(...ROWS.map((r) => r.inr));
  return (
    <div ref={ref} className="space-y-4">
      {ROWS.map((r, i) => {
        const extra = r.inr - OURS.inr;
        return (
          <div key={r.key}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <Mark row={r} />
                <span
                  className={`truncate text-sm ${r.ours ? "font-semibold text-stone-900" : "text-stone-700"}`}
                >
                  {r.name} <span className="font-normal text-stone-500">{r.tier}</span>
                </span>
              </span>
              <span
                className={`shrink-0 text-sm tabular-nums ${r.ours ? "font-semibold text-emerald-800" : "text-stone-700"}`}
              >
                {rupees(r.inr)}
                {r.usd ? <span className="ml-1 text-xs text-stone-500">(${r.usd})</span> : null}
              </span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-stone-100">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: inView ? `${(r.inr / max) * 100}%` : 0 }}
                transition={{ delay: i * 0.06, duration: 0.7, ease: "easeOut" }}
                className={`h-full rounded-full ${r.ours ? "bg-emerald-900" : "bg-stone-400"}`}
              />
            </div>
            {!r.ours && extra > 0 ? (
              <p className="mt-1 text-xs text-stone-500">
                {rupees(extra)} more than Black Whole each month
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function YearLines() {
  const { ref, inView } = useReveal();
  const W = 640;
  const H = 260;
  const L = 52;
  const R = 12;
  const T = 12;
  const B = 28;
  const top = Math.max(...LINES.map((l) => l.inr)) * 12;
  const step = Math.ceil(top / 3 / 6000) * 6000;
  const max = step * 3;
  const x = (month: number) => L + (month / 12) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - T - B);

  return (
    <div ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="What twelve months cost in rupees at the entry paid plan"
      >
        {[0, 1, 2, 3].map((n) => (
          <g key={n}>
            <line
              x1={L}
              x2={W - R}
              y1={y(n * step)}
              y2={y(n * step)}
              stroke="currentColor"
              strokeOpacity={0.12}
            />
            <text
              x={L - 8}
              y={y(n * step) + 4}
              fontSize={12}
              textAnchor="end"
              fill="currentColor"
              fillOpacity={0.6}
            >
              {rupees(n * step)}
            </text>
          </g>
        ))}
        {[0, 3, 6, 9, 12].map((m) => (
          <text
            key={m}
            x={x(m)}
            y={H - 8}
            fontSize={12}
            textAnchor={m === 0 ? "start" : m === 12 ? "end" : "middle"}
            fill="currentColor"
            fillOpacity={0.6}
          >
            {m === 0 ? "Start" : `${m} mo`}
          </text>
        ))}
        {LINES.map((l, i) => (
          <motion.path
            key={l.key}
            d={`M ${x(0)} ${y(0)} L ${x(12)} ${y(l.inr * 12)}`}
            fill="none"
            stroke={LINE_COLORS[l.key] ?? "#78716c"}
            strokeWidth={l.ours ? 4 : 2.5}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: inView ? 1 : 0 }}
            transition={{ delay: i * 0.12, duration: 1, ease: "easeInOut" }}
          />
        ))}
      </svg>
      <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {LINES.map((l) => (
          <li
            key={l.key}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm text-stone-700"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: LINE_COLORS[l.key] ?? "#78716c" }}
              />
              <span className={`truncate ${l.ours ? "font-semibold text-stone-900" : ""}`}>
                {l.name} {l.tier}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{rupees(l.inr * 12)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PriceComparisonCharts() {
  const priciest = ROWS[ROWS.length - 1] ?? OURS;
  return (
    <div className="mt-6">
      <p className="text-stone-600">
        One month of the entry paid plan, in rupees. Black Whole Pro is {rupees(OURS.inr)}; the
        tools below run from {rupees(ROWS.find((r) => !r.ours)?.inr ?? 0)} to {rupees(priciest.inr)}
        .
      </p>

      <div className="mt-6 space-y-4">
        <Panel title="Price for one month" subtitle="Entry paid plan at list price, lowest first">
          <MonthlyBars />
        </Panel>

        <Panel
          title="What a full year adds up to"
          subtitle="Illustrative twelve months at the same list price, not a required annual commitment"
        >
          <YearLines />
        </Panel>

        <Panel
          title={`What ${rupees(OURS.inr)} gets you on Black Whole`}
          subtitle="Pro plan features at listed price; applicable taxes shown before payment"
        >
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-sm text-stone-700">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-content-center rounded-full bg-emerald-50">
                  <Check className="h-3 w-3 text-emerald-700" />
                </span>
                <span className="min-w-0">{b}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Side by side" subtitle="Plan, monthly price and how each one bills you">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Tool
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="py-2 pr-4 font-medium">
                    Per month
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    How you pay
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr
                    key={r.key}
                    className={`border-b border-stone-100 last:border-0 ${r.ours ? "bg-emerald-50/60" : ""}`}
                  >
                    <th scope="row" className="py-3 pr-4 font-medium text-stone-900">
                      <span className="flex items-center gap-2 pl-2">
                        <Mark row={r} />
                        {r.name}
                      </span>
                    </th>
                    <td className="py-3 pr-4 text-stone-700">{r.tier}</td>
                    <td className="py-3 pr-4 tabular-nums text-stone-900">{rupees(r.inr)}</td>
                    <td className="py-3 pr-2 text-stone-700">
                      {r.ours
                        ? "Card: monthly renewal. UPI: no renewal."
                        : "Subscription listed in US dollars"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <p className="mt-5 text-xs leading-5 text-stone-500">
        Other tools' prices are each vendor's own published list price for its entry paid monthly
        plan, read on {PRICES_CHECKED_ON} and converted at ₹{USD_INR} per US dollar; your bank's
        rate and taxes will differ. Prices change often, so check the vendor before relying on them.
        Plans differ in what they include — this compares price, not features.
      </p>
    </div>
  );
}
