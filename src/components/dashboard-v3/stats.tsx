import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Delta, DeltaIcon, DeltaValue } from "./delta";
import { BorderBeam, FadeIn, NumberTicker } from "@/components/animations";

export type Stat = {
  label: string;
  value: string;
  delta?: number;
  hint: string;
};

export function DashboardStats({ stats }: { stats: Stat[] }) {
  return (
    <>
      {stats.map((s, i) => (
        <StatCard key={s.label} stat={s} index={i} />
      ))}
    </>
  );
}

function StatCard({ stat, index }: { stat: Stat; index: number }) {
  const { label, value, delta, hint } = stat;
  const num = Number(value.replace(/[^0-9.]/g, ""));
  const isCount = /^[\s]*[\d,.]+[\s]*$/.test(value) && Number.isFinite(num) && num > 0;
  return (
    <FadeIn delay={index * 0.07} className="h-full">
    <Card className="relative h-full overflow-hidden">
      <BorderBeam duration={7} delay={index * 1.4} />
      <CardHeader>
        <CardTitle className="font-normal text-muted-foreground text-xs">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-balance font-semibold text-2xl tabular-nums tracking-tight">
          {isCount ? <NumberTicker value={num} delay={index * 0.12} /> : value}
        </p>
      </CardContent>
      <CardFooter className="gap-1.5 text-xs">
        {typeof delta === "number" ? (
          <Delta value={delta} variant="default">
            <DeltaIcon />
            <DeltaValue />
          </Delta>
        ) : null}
        <span className="text-pretty text-muted-foreground">{hint}</span>
      </CardFooter>
    </Card>
    </FadeIn>
  );
}
