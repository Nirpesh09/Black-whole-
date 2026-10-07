"use client";

import { useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { formatChartAxisTick, formatChartTooltipDate, buildIsoDate } from "./format";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Delta, DeltaIcon, DeltaValue } from "./delta";

type PeriodDays = 7 | 14 | 30 | 60 | 90;

// Recharts XAxis: `interval` is tick skip index (0 = all, 1 = every other, …).
const xAxisIntervalByPeriod: Record<PeriodDays, number> = {
  7: 0,
  14: 1,
  30: 3,
  60: 4,
  90: 6,
};

type BuildRow = {
  date: string;
  builds: number;
};

const chartConfig = {
  builds: {
    label: "Builds",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

/** Aggregates ISO timestamps into a continuous daily series covering the last `days` days. */
function toDailySeries(timestamps: string[], days: number): BuildRow[] {
  const byDay = new Map<string, number>();
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  for (const ts of timestamps) {
    const t = new Date(ts).getTime();
    if (t < cutoff) continue;
    const key = buildIsoDate(new Date(t));
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }
  const rows: BuildRow[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = buildIsoDate(d);
    rows.push({ date: key, builds: byDay.get(key) ?? 0 });
  }
  return rows;
}

export function BuildActivityAreaChart({ timestamps }: { timestamps: string[] }) {
  const chartUid = useId().replace(/:/g, "");
  const idAreaGradient = `builds-area-grad-${chartUid}`;
  const [periodDays, setPeriodDays] = useState<PeriodDays>(30);

  const chartRows = useMemo(
    () => toDailySeries(timestamps, periodDays),
    [timestamps, periodDays]
  );

  // Footer delta: first → last point in the active series (not calendar MoM).
  const growthPct = useMemo(() => {
    const first = chartRows[0]?.builds ?? 0;
    const last = chartRows.at(-1)?.builds ?? first;
    return first ? ((last - first) / first) * 100 : last > 0 ? 100 : 0;
  }, [chartRows]);

  // Extra spacing so long ranges don't collide; pairs with `interval` above.
  const xAxisMinTickGap: number | undefined =
    periodDays <= 7 ? undefined : Math.max(8, Math.min(52, Math.floor(periodDays / 2)));

  const totalInRange = useMemo(
    () => chartRows.reduce((s, r) => s + r.builds, 0),
    [chartRows]
  );

  return (
    <Card className="md:col-span-2 lg:col-span-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-balance">
          Build activity
          <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
            {totalInRange} in range
          </span>
        </CardTitle>
        <Select
          onValueChange={(v) => {
            setPeriodDays(Number(v) as PeriodDays);
          }}
          value={String(periodDays)}
        >
          <SelectTrigger
            aria-label="Build activity time range"
            className="h-8 w-full min-w-36 sm:w-fit"
          >
            <SelectValue placeholder="Range" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="60">Last 60 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        <ChartContainer
          className="aspect-auto h-60 w-full p-0"
          config={chartConfig}
        >
          <AreaChart
            accessibilityLayer
            data={[...chartRows]}
            margin={{ left: 24, right: 8, top: 8, bottom: 0 }}
          >
            <defs>
              <linearGradient id={idAreaGradient} x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="var(--color-builds)"
                  stopOpacity={0.2}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-builds)"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid horizontal={false} strokeDasharray="2 2" />
            <XAxis
              axisLine={false}
              dataKey="date"
              interval={xAxisIntervalByPeriod[periodDays]}
              minTickGap={xAxisMinTickGap}
              tickFormatter={(value) => formatChartAxisTick(String(value), periodDays)}
              tickLine={false}
              tickMargin={8}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  className="min-w-36"
                  indicator="line"
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as BuildRow | undefined;
                    if (!row?.date) {
                      return "";
                    }
                    return formatChartTooltipDate(row.date, "short");
                  }}
                />
              }
            />
            <Area
              dataKey="builds"
              dot={false}
              fill={`url(#${idAreaGradient})`}
              stroke="var(--color-builds)"
              strokeWidth={2}
              type="monotone"
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
      <CardFooter className="flex items-center justify-between">
        <div className="flex items-center gap-1 text-muted-foreground text-xs">
          <Delta value={growthPct}>
            <DeltaIcon />
            <DeltaValue />
          </Delta>
          <p className="inline-flex text-pretty">
            vs first day in last {periodDays} days.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">New projects per day</p>
      </CardFooter>
    </Card>
  );
}
