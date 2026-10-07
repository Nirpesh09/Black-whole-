"use client";

import * as React from "react";
import { LabelList, Pie, PieChart } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
} from "@/components/ui/chart";

export type ProjectMixDatum = {
  category: string;
  /** Percent of total (0–100). Usually sums to 100. */
  share: number;
};

const SLICE_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

function buildSlices(data: readonly ProjectMixDatum[]): {
  chartConfig: ChartConfig;
  pieData: {
    key: string;
    category: string;
    share: number;
    fill: string;
  }[];
} {
  const chartConfig: ChartConfig = {
    share: {
      label: "Share",
    },
  };

  const pieData = data.map((row, i) => {
    const key = `s${i}`;
    const color = SLICE_PALETTE[i % SLICE_PALETTE.length];
    chartConfig[key] = {
      label: row.category,
      color,
    };
    return {
      key,
      category: row.category,
      share: row.share,
      fill: `var(--color-${key})`,
    };
  });

  return { chartConfig, pieData };
}

export function ProjectMixChart({ data }: { data: ProjectMixDatum[] }) {
  const { chartConfig, pieData } = React.useMemo(
    () => buildSlices(data),
    [data]
  );

  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle>Projects by state</CardTitle>
        <CardDescription>All-time share of your projects.</CardDescription>
      </CardHeader>
      <CardContent className="my-auto p-0">
        <ChartContainer
          className="aspect-auto h-72 w-full"
          config={chartConfig}
        >
          <PieChart accessibilityLayer>
            <Pie
              cornerRadius={4}
              data={pieData}
              dataKey="share"
              innerRadius={64}
              nameKey="category"
              strokeWidth={2}
            >
              <LabelList
                className="fill-background font-medium"
                dataKey="share"
                fill="currentColor"
                fontWeight={500}
                formatter={(label: number) => {
                  const n = Number(label);
                  return Number.isFinite(n) ? `${n}%` : String(label ?? "");
                }}
                position="inside"
                stroke="none"
              />
            </Pie>
            <ChartLegend
              className="mt-4 flex-wrap gap-2 [&>*]:basis-1/4 [&>*]:justify-center"
              content={<ChartLegendContent className="flex flex-wrap gap-3 pt-2" nameKey="key" />}
            />
          </PieChart>
        </ChartContainer>
      </CardContent>

    </Card>
  );
}
