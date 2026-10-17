import { cn } from "@/lib/utils";

// Skiper-style "rolling text": two stacked lines; the top one rolls away on hover.
export function RollingText({
  text,
  className,
  labelClassName,
}: {
  text: string;
  className?: string;
  labelClassName?: string;
}) {
  return (
    <span className={cn("roll-text inline-flex flex-col overflow-hidden", className)}>
      <span className={cn("roll-text-inner", labelClassName)}>
        <span className="block transition-transform duration-400 ease-[cubic-bezier(0.76,0,0.24,1)]">
          {text}
        </span>
        <span className="block text-primary transition-transform duration-400 ease-[cubic-bezier(0.76,0,0.24,1)]">
          {text}
        </span>
      </span>
      <style>{`
        .roll-text-inner { display: block; position: relative; top: 0; left: 0; }
        .roll-text:hover .roll-text-inner span:first-child { transform: translateY(-100%); }
        .roll-text:hover .roll-text-inner span:last-child { transform: translateY(-100%); }
        .roll-text-inner span:last-child { transform: translateY(100%); }
      `}</style>
    </span>
  );
}
