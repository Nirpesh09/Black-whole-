import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, useReducedMotion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { userBuildActivity } from "@/lib/platform-stats.functions";
import { CountUp } from "@/components/dashboard/count-up";
import { STUDIO_EASE } from "./motion";

const chartConfig = {
  builds: {
    label: "Builds",
    color: "var(--color-indigo, #4f46e5)",
  },
} satisfies ChartConfig;

/** Buckets the user's build timestamps into the last 12 Monday-started weeks. */
function toWeeklyBuckets(timestamps: string[]) {
  const now = new Date();
  const buckets = Array.from({ length: 12 }, (_, i) => ({
    week: (() => {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - start.getDay() + 1 - (11 - i) * 7);
      return start;
    })(),
    builds: 0,
  }));
  for (const ts of timestamps) {
    const d = new Date(ts);
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (d >= buckets[i].week) {
        buckets[i].builds += 1;
        break;
      }
    }
  }
  return buckets.map((b) => ({
    // label like "Sep 22"
    label: b.week.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    builds: b.builds,
  }));
}

export function BuildActivityChart() {
  const fetchActivity = useServerFn(userBuildActivity);
  const reduceMotion = useReducedMotion();

  const { data, isLoading } = useQuery({
    queryKey: ["build-activity"],
    queryFn: () => fetchActivity(),
    staleTime: 60_000,
  });

  const { chartData, total, peak, peakLabel, trend } = useMemo(() => {
    const timestamps = data?.timestamps ?? [];
    const chartData = toWeeklyBuckets(timestamps);
    const total = data?.total ?? 0;
    const peak = Math.max(...chartData.map((d) => d.builds), 0);
    const peakLabel = chartData.find((d) => d.builds === peak)?.label ?? "—";
    const recent4 = chartData.slice(-4).reduce((s, d) => s + d.builds, 0);
    const prior4 = chartData.slice(-8, -4).reduce((s, d) => s + d.builds, 0);
    const trend =
      prior4 === 0 ? (recent4 > 0 ? 100 : 0) : Math.round(((recent4 - prior4) / prior4) * 100);
    return { chartData, total, peak, peakLabel, trend };
  }, [data]);

  return (
    <motion.section
      aria-labelledby="build-activity-heading"
      initial={reduceMotion ? false : { opacity: 0, y: 24, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-100px" }}
      transition={{ duration: 0.8, ease: STUDIO_EASE }}
    >
      <Card className="w-full overflow-hidden border-slate-200/70 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.08)]">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle
              id="build-activity-heading"
              className="flex items-center gap-2 text-base font-semibold text-slate-900"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              Build Activity
            </CardTitle>
            <CardDescription className="text-sm text-slate-500">
              Your builds over the last 12 weeks
            </CardDescription>
          </div>
          {trend !== 0 && (
            <Badge
              variant="secondary"
              className={`shrink-0 tabular-nums ${
                trend > 0
                  ? "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10"
                  : "bg-rose-500/10 text-rose-700 hover:bg-rose-500/10"
              }`}
            >
              {trend > 0 ? "+" : ""}
              {trend}% last 4 weeks
            </Badge>
          )}
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <div className="grid grid-cols-3 rounded-xl border border-slate-200/70 bg-slate-50/60">
            <div className="flex flex-col gap-1 px-5 py-4">
              <span className="text-xs font-medium text-slate-500">Total builds</span>
              <span className="font-display text-2xl font-bold tabular-nums text-slate-900">
                {isLoading ? <span className="text-slate-300">··</span> : <CountUp value={total} />}
              </span>
            </div>
            <div className="flex flex-col gap-1 border-l border-slate-200/70 px-5 py-4">
              <span className="text-xs font-medium text-slate-500">Best week</span>
              <span className="font-display text-2xl font-bold tabular-nums text-slate-900">
                {isLoading ? <span className="text-slate-300">··</span> : peak}
              </span>
            </div>
            <div className="flex flex-col gap-1 border-l border-slate-200/70 px-5 py-4">
              <span className="text-xs font-medium text-slate-500">Best week of</span>
              <span className="font-display text-2xl font-bold tabular-nums text-slate-900">
                {isLoading ? <span className="text-slate-300">··</span> : peakLabel}
              </span>
            </div>
          </div>

          <ChartContainer
            config={chartConfig}
            className="h-52 w-full [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-offset-2 [&_.recharts-surface:focus-visible]:outline-solid"
          >
            <AreaChart aria-label="Builds per week" data={chartData} margin={{ left: 0, right: 0 }}>
              <defs>
                <linearGradient id="fillBuilds" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                interval="preserveStartEnd"
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    formatter={(value) => `${Number(value).toLocaleString("en-US")} build${Number(value) === 1 ? "" : "s"}`}
                    labelFormatter={(label) => `Week of ${label}`}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="builds"
                stroke="#4f46e5"
                strokeWidth={2}
                fill="url(#fillBuilds)"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: "#4f46e5" }}
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </motion.section>
  );
}
