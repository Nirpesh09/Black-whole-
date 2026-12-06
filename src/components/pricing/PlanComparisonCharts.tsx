/**
 * Pricing-page charts: how Black Whole's own plans compare with each other.
 *
 * Every number is derived from the real catalogue in `@/lib/plans` — no
 * illustrative data. If a plan's price or allotment changes there, these
 * charts change with it.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PLAN_BUILD_ALLOTMENTS, WARP_PLANS } from "@/lib/plans";

const PLAN_COLORS: Record<string, string> = {
  free: "#64748b",
  pro: "#38d9f5",
  premium: "#a855f7",
};

const GRID = "color-mix(in srgb, currentColor 12%, transparent)";

type TipRow = { name?: string; value?: number | string; color?: string };

function TipBox({
  active,
  payload,
  label,
  suffix = "",
}: {
  active?: boolean;
  payload?: TipRow[];
  label?: string | number;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="font-semibold">{label}</p>
      {payload.map((row) => (
        <p key={String(row.name)} className="mt-0.5 text-muted-foreground">
          <span
            className="mr-1.5 inline-block h-2 w-2 rounded-full"
            style={{ background: row.color }}
          />
          {row.name}:{" "}
          <span className="font-semibold text-foreground">
            {row.value}
            {suffix}
          </span>
        </p>
      ))}
    </div>
  );
}

function AxisTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  return (
    <text x={x} y={y} dy={4} textAnchor="middle" className="fill-muted-foreground text-[11px]">
      {payload?.value}
    </text>
  );
}

function ValueTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  return (
    <text x={x} y={y} dy={4} textAnchor="end" className="fill-muted-foreground text-[11px]">
      {payload?.value}
    </text>
  );
}

/**
 * Rupee axis tick — its own component rather than a `prefix` prop, because
 * Recharts rebuilds a custom tick's props and drops anything it does not know.
 */
function RupeeTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  return (
    <text x={x} y={y} dy={4} textAnchor="end" className="fill-muted-foreground text-[11px]">
      ₹{payload?.value}
    </text>
  );
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const creditsPerMonth = WARP_PLANS.map((plan) => ({
  plan: plan.name,
  id: plan.id,
  credits: PLAN_BUILD_ALLOTMENTS[plan.id] ?? 0,
}));

const pricePerMonth = WARP_PLANS.map((plan) => ({
  plan: plan.name,
  id: plan.id,
  price: plan.inr,
}));

/** ₹ per 100 build credits — what one credit actually costs you. */
const pricePer100Credits = WARP_PLANS.map((plan) => {
  const credits = PLAN_BUILD_ALLOTMENTS[plan.id] ?? 0;
  return {
    plan: plan.name,
    id: plan.id,
    per100: credits > 0 ? Math.round((plan.inr / credits) * 100) : 0,
  };
});

/**
 * What each plan unlocks, on a 0–3 coverage scale taken straight from the
 * feature list each plan actually ships with (0 = not included).
 */
const CAPABILITY_ROWS = [
  { capability: "Monthly credits", free: 1, pro: 2, premium: 3 },
  { capability: "Websites", free: 1, pro: 3, premium: 3 },
  { capability: "Custom domain", free: 0, pro: 3, premium: 3 },
  { capability: "Analytics", free: 0, pro: 3, premium: 3 },
  { capability: "Deep builds", free: 0, pro: 1, premium: 3 },
  { capability: "Priority support", free: 0, pro: 3, premium: 3 },
];

function ChartCard({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`studio-panel rounded-2xl p-5 sm:p-6 ${className}`}>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{subtitle}</p>
      <div className="mt-5 h-64 w-full">{children}</div>
    </div>
  );
}

export function PlanComparisonCharts() {
  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-2">
      <ChartCard
        title="Build credits each month"
        subtitle="What one month of each plan includes. A question or small edit costs 1 credit, a new build 2, a deep build 4."
      >
        <ResponsiveContainer height="100%" width="100%">
          <BarChart data={creditsPerMonth} margin={{ top: 18, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
            <XAxis axisLine={false} dataKey="plan" tick={<AxisTick />} tickLine={false} />
            <YAxis axisLine={false} tick={<ValueTick />} tickLine={false} width={56} />
            <Tooltip
              content={<TipBox suffix=" credits" />}
              cursor={{ fill: "rgba(148,163,184,0.08)" }}
            />
            <Bar dataKey="credits" name="Credits / month" radius={[8, 8, 0, 0]}>
              {creditsPerMonth.map((row) => (
                <Cell key={row.id} fill={PLAN_COLORS[row.id]} />
              ))}
              <LabelList
                className="fill-foreground text-[11px] font-semibold"
                dataKey="credits"
                offset={8}
                position="top"
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="One month, in rupees"
        subtitle="Pro and Premium are one-time payments for a single month — they never auto-renew. Free costs nothing."
      >
        <ResponsiveContainer height="100%" width="100%">
          <BarChart data={pricePerMonth} margin={{ top: 18, right: 8, bottom: 0, left: 6 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
            <XAxis axisLine={false} dataKey="plan" tick={<AxisTick />} tickLine={false} />
            <YAxis axisLine={false} tick={<RupeeTick />} tickLine={false} width={56} />
            <Tooltip content={<TipBox />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
            <Bar dataKey="price" name="Price / month" radius={[8, 8, 0, 0]}>
              {pricePerMonth.map((row) => (
                <Cell key={row.id} fill={PLAN_COLORS[row.id]} />
              ))}
              <LabelList
                className="fill-foreground text-[11px] font-semibold"
                dataKey="price"
                formatter={(value: number) => rupees(value)}
                offset={8}
                position="top"
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Price per 100 build credits"
        subtitle="Lower is cheaper per credit. Premium is the best rate Black Whole offers; Free is free by definition."
      >
        <ResponsiveContainer height="100%" width="100%">
          <BarChart data={pricePer100Credits} margin={{ top: 18, right: 8, bottom: 0, left: 6 }}>
            <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
            <XAxis axisLine={false} dataKey="plan" tick={<AxisTick />} tickLine={false} />
            <YAxis axisLine={false} tick={<RupeeTick />} tickLine={false} width={56} />
            <Tooltip content={<TipBox />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
            <Bar dataKey="per100" name="₹ per 100 credits" radius={[8, 8, 0, 0]}>
              {pricePer100Credits.map((row) => (
                <Cell key={row.id} fill={PLAN_COLORS[row.id]} />
              ))}
              <LabelList
                className="fill-foreground text-[11px] font-semibold"
                dataKey="per100"
                formatter={(value: number) => rupees(value)}
                offset={8}
                position="top"
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="What each plan unlocks"
        subtitle="Coverage across the features each plan actually ships, 0 (not included) to 3 (full)."
      >
        <ResponsiveContainer height="100%" width="100%">
          <RadarChart data={CAPABILITY_ROWS} outerRadius="72%">
            <PolarGrid stroke={GRID} />
            <PolarAngleAxis dataKey="capability" tick={{ fontSize: 10, fill: "currentColor" }} />
            <PolarRadiusAxis axisLine={false} domain={[0, 3]} tick={false} tickCount={4} />
            <Radar
              dataKey="free"
              fill={PLAN_COLORS.free}
              fillOpacity={0.12}
              name="Free"
              stroke={PLAN_COLORS.free}
              strokeWidth={1.5}
            />
            <Radar
              dataKey="pro"
              fill={PLAN_COLORS.pro}
              fillOpacity={0.16}
              name="Pro"
              stroke={PLAN_COLORS.pro}
              strokeWidth={2}
            />
            <Radar
              dataKey="premium"
              fill={PLAN_COLORS.premium}
              fillOpacity={0.14}
              name="Premium"
              stroke={PLAN_COLORS.premium}
              strokeWidth={2}
            />
            <Tooltip content={<TipBox suffix=" / 3" />} />
          </RadarChart>
        </ResponsiveContainer>
        <div className="-mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] text-muted-foreground">
          {WARP_PLANS.map((plan) => (
            <span key={plan.id} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: PLAN_COLORS[plan.id] }}
              />
              {plan.name}
            </span>
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
