/**
 * Pricing-page charts: Black Whole against the big coding tools.
 *
 * Only list prices are compared — one month of the vendor's entry paid tier
 * against one month of Black Whole. Nothing is claimed about features,
 * output quality or credits, because those units are not interchangeable
 * between products. Prices live in `@/lib/competitor-pricing`.
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { COMPETITOR_TOOLS, PRICES_CHECKED_ON, USD_INR, usdToInr } from "@/lib/competitor-pricing";
import { WARP_PLANS } from "@/lib/plans";

const OURS = "#38d9f5";
const OURS_PREMIUM = "#a855f7";
const THEIRS = "#64748b";

const GRID = "color-mix(in srgb, currentColor 12%, transparent)";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

type Row = {
  key: string;
  name: string;
  /** Compact label for the chart axis, so bars keep room on a phone. */
  short: string;
  tier: string;
  inr: number;
  usd: number;
  logo?: string;
  source?: string;
  ours: boolean;
  color: string;
};

const PRO = WARP_PLANS.find((plan) => plan.id === "pro");
const PREMIUM = WARP_PLANS.find((plan) => plan.id === "premium");

const ROWS: Row[] = [
  ...(PRO
    ? [
        {
          key: "bw-pro",
          name: "Black Whole Pro",
          short: "BW Pro",
          tier: "Pro",
          inr: PRO.inr,
          usd: Math.round((PRO.inr / USD_INR) * 100) / 100,
          ours: true,
          color: OURS,
        },
      ]
    : []),
  ...(PREMIUM
    ? [
        {
          key: "bw-premium",
          name: "Black Whole Premium",
          short: "BW Premium",
          tier: "Premium",
          inr: PREMIUM.inr,
          usd: Math.round((PREMIUM.inr / USD_INR) * 100) / 100,
          ours: true,
          color: OURS_PREMIUM,
        },
      ]
    : []),
  ...COMPETITOR_TOOLS.map((tool) => ({
    key: tool.key,
    name: tool.name,
    short: tool.short,
    tier: tool.tier,
    inr: usdToInr(tool.usdPerMonth),
    usd: tool.usdPerMonth,
    logo: tool.logo,
    source: tool.source,
    ours: false,
    color: THEIRS,
  })),
].sort((a, b) => a.inr - b.inr);

/** Black Whole Premium is the 100 line. */
const PREMIUM_INR = PREMIUM?.inr ?? 1499;

const INDEX_ROWS = ROWS.map((row) => ({
  ...row,
  index: Math.round((row.inr / PREMIUM_INR) * 100),
}));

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
  const row = payload[0];
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="font-semibold">{label}</p>
      <p className="mt-0.5 text-muted-foreground">
        {row?.name}:{" "}
        <span className="font-semibold text-foreground">
          {row?.value}
          {suffix}
        </span>
      </p>
    </div>
  );
}

/** A brand chip + name on the category axis, so every bar carries its logo. */
function LogoTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  const row = ROWS.find((item) => item.key === payload?.value);
  return (
    <g transform={`translate(${x},${y})`}>
      <rect className="fill-foreground/10" height={20} rx={5} width={20} x={-110} y={-10} />
      {row?.logo ? (
        <>
          <rect fill="#ffffff" height={20} rx={5} width={20} x={-110} y={-10} />
          <image height={14} href={row.logo} width={14} x={-107} y={-7} />
        </>
      ) : (
        <text className="fill-foreground text-[9px] font-bold" textAnchor="middle" x={-100} y={3}>
          BW
        </text>
      )}
      <text className="fill-muted-foreground text-[11px]" x={-84} y={4}>
        {row?.short ?? payload?.value}
      </text>
    </g>
  );
}

function PlainTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string | number };
}) {
  const row = ROWS.find((item) => item.key === payload?.value);
  return (
    <text className="fill-muted-foreground text-[11px]" textAnchor="end" x={x - 8} y={y} dy={4}>
      {row?.short ?? payload?.value}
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
    <text className="fill-muted-foreground text-[11px]" textAnchor="end" x={x} y={y} dy={4}>
      {payload?.value}
    </text>
  );
}

export function CompetitorPriceCharts() {
  const cheapestTheirs = ROWS.filter((row) => !row.ours).sort((a, b) => a.inr - b.inr)[0];
  const dearestTheirs = ROWS.filter((row) => !row.ours).sort((a, b) => b.inr - a.inr)[0];

  return (
    <div className="mt-6 space-y-5">
      <div className="studio-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold">One month of each tool</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Entry paid tier, list price, in rupees at ₹{USD_INR}/$ (checked {PRICES_CHECKED_ON}).
              Black Whole Pro and Premium are one-time 1-month payments.
            </p>
          </div>
        </div>
        <div className="mt-5 h-[380px] w-full">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart
              data={ROWS}
              layout="vertical"
              margin={{ top: 4, right: 56, bottom: 4, left: 0 }}
            >
              <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="2 4" />
              <XAxis
                axisLine={false}
                tick={<ValueTick />}
                tickFormatter={(value: number) => `₹${value}`}
                tickLine={false}
                type="number"
              />
              <YAxis
                axisLine={false}
                dataKey="key"
                tick={<LogoTick />}
                tickLine={false}
                type="category"
                width={118}
              />
              <Tooltip content={<TipBox suffix="" />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
              <Bar barSize={18} dataKey="inr" name="Per month" radius={[0, 6, 6, 0]}>
                {ROWS.map((row) => (
                  <Cell key={row.key} fill={row.color} fillOpacity={row.ours ? 1 : 0.75} />
                ))}
                <LabelList
                  className="fill-foreground text-[11px] font-semibold"
                  dataKey="inr"
                  formatter={(value: number) => rupees(value)}
                  position="right"
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {cheapestTheirs && dearestTheirs ? (
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            The tools above run from {rupees(cheapestTheirs.inr)} ({cheapestTheirs.name}) to{" "}
            {rupees(dearestTheirs.inr)} ({dearestTheirs.name}) a month. Black Whole Premium is{" "}
            {rupees(PREMIUM_INR)}, and Pro is {rupees(PRO?.inr ?? 799)}.
          </p>
        ) : null}
      </div>

      <div className="studio-panel rounded-2xl p-5 sm:p-6">
        <h3 className="font-display text-lg font-semibold">Price against Black Whole Premium</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Black Whole Premium = 100. A longer bar means that tool's entry tier costs more per month.
        </p>
        <div className="mt-5 h-[380px] w-full">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart
              data={INDEX_ROWS}
              layout="vertical"
              margin={{ top: 4, right: 56, bottom: 4, left: 8 }}
            >
              <CartesianGrid horizontal={false} stroke={GRID} strokeDasharray="2 4" />
              <XAxis axisLine={false} tick={<ValueTick />} tickLine={false} type="number" />
              <YAxis
                axisLine={false}
                dataKey="key"
                tick={<PlainTick />}
                tickLine={false}
                type="category"
                width={104}
              />
              <ReferenceLine stroke="#94a3b8" strokeDasharray="4 4" x={100} />
              <Tooltip
                content={<TipBox suffix=" vs Premium" />}
                cursor={{ fill: "rgba(148,163,184,0.08)" }}
              />
              <Bar barSize={16} dataKey="index" name="Index" radius={[0, 6, 6, 0]}>
                {INDEX_ROWS.map((row) => (
                  <Cell key={row.key} fill={row.color} fillOpacity={row.ours ? 1 : 0.7} />
                ))}
                <LabelList
                  className="fill-foreground text-[11px] font-semibold"
                  dataKey="index"
                  position="right"
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="studio-panel overflow-hidden rounded-2xl">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h3 className="font-display text-lg font-semibold">The numbers behind the bars</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Vendor list prices, read from each vendor's own pricing page on {PRICES_CHECKED_ON}.
            Rupees are converted at ₹{USD_INR}/$ and rounded.
          </p>
        </div>
        <div className="divide-y divide-border">
          {[...ROWS]
            .sort((a, b) => b.inr - a.inr)
            .map((row) => (
              <div className="flex items-center gap-3 px-4 py-3 sm:px-6" key={row.key}>
                <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-foreground/5">
                  {row.logo ? (
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-white">
                      <img
                        alt={`${row.name} logo`}
                        className="h-5 w-5"
                        height={20}
                        src={row.logo}
                        width={20}
                      />
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold">BW</span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm ${row.ours ? "font-semibold" : ""}`}>
                    {row.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {row.tier}
                    </span>
                  </p>
                  {row.source ? (
                    <p className="truncate text-[11px] text-muted-foreground">{row.source}</p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">blackwhole.online</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-sm ${row.ours ? "font-semibold" : ""}`}>{rupees(row.inr)}</p>
                  <p className="text-[11px] text-muted-foreground">${row.usd.toFixed(2)}</p>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
