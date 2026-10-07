"use client";

import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, XAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Delta, DeltaIcon, DeltaValue } from "./delta";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Average builds per weekday over the last 12 weeks, from the user's project timestamps. */
function toWeekdayRhythm(timestamps: string[]): { day: string; avgBuilds: number }[] {
  const cutoff = Date.now() - 12 * 7 * 24 * 60 * 60 * 1000;
  const totals = new Map<number, { sum: number }>();
  for (const ts of timestamps) {
    const d = new Date(ts);
    if (d.getTime() < cutoff) continue;
    // JS getDay: 0=Sun..6=Sat → ISO index 0=Mon..6=Sun
    const isoIdx = (d.getDay() + 6) % 7;
    const t = totals.get(isoIdx) ?? { sum: 0 };
    t.sum += 1;
    totals.set(isoIdx, t);
  }
  // weeks covered can be fractional; use 12 for a stable average
  return WEEKDAYS.map((day, isoIdx) => ({
    day,
    avgBuilds: (totals.get(isoIdx)?.sum ?? 0) / 12,
  }));
}

const chartConfig = {
  avgBuilds: {
    label: "Avg builds",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export function WeekdayRhythmChart({ timestamps }: { timestamps: string[] }) {
  const rhythm = useMemo(() => toWeekdayRhythm(timestamps), [timestamps]);

  const busiest = useMemo(
    () =>
      rhythm.reduce(
        (best, r) => (r.avgBuilds > best.avgBuilds ? r : best),
        rhythm[0] ?? { day: "—", avgBuilds: 0 }
      ),
    [rhythm]
  );

  const first = rhythm[0]?.avgBuilds ?? 0;
  const last = rhythm.at(-1)?.avgBuilds ?? first;
  const trendPct = first > 0 ? ((last - first) / first) * 100 : 0;

  return (
    <Card className="md:col-span-2">
      <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>Weekly rhythm</CardTitle>
          <CardDescription>Avg builds per weekday, last 12 weeks</CardDescription>
        </div>
        <div className="space-y-1">
          <CardTitle className="text-right">{busiest.day}</CardTitle>
          <CardDescription>most productive day</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="mt-auto">
        <ChartContainer
          className="aspect-auto h-56 w-full"
          config={chartConfig}
        >
          <LineChart
            accessibilityLayer
            data={rhythm}
            margin={{ left: 12, right: 12, top: 12, bottom: 0 }}
          >
            <CartesianGrid horizontal={false} strokeDasharray="3 3" />
            <XAxis
              axisLine={false}
              dataKey="day"
              interval={0}
              minTickGap={8}
              tickLine={false}
              tickMargin={8}
            />
            <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
            <Line
              dataKey="avgBuilds"
              dot={false}
              stroke="var(--color-avgBuilds)"
              strokeWidth={2.5}
              type="monotone"
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
      <CardFooter>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-muted-foreground text-xs">
          <Delta value={trendPct}>
            <DeltaIcon />
            <DeltaValue />
          </Delta>
          <span className="inline-flex min-w-0 text-pretty">
            Mon → Sun trend
          </span>
        </div>
        <p className="text-xs text-muted-foreground">When you build most</p>
      </CardFooter>
    </Card>
  );
}
