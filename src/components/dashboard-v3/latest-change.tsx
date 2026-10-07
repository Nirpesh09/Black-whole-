"use client";

import { cn } from "@/lib/utils";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

const latestChange = {
  badge: "NEW",
  title: "Studio dashboard v3",
  description: "Full analytics panel is live.",
} as const;

export function LatestChange() {
  const [isOpen, setIsOpen] = useState(true);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className={cn(
        "rounded-lg group/latest-change size-full min-h-27 justify-center border bg-background",
        "relative flex size-full flex-col gap-1 overflow-hidden px-4 pt-3 pb-1 *:text-nowrap",
        "transition-opacity group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:opacity-0"
      )}
    >
      <span className="font-light font-mono text-[10px] text-muted-foreground">
        {latestChange.badge}
      </span>
      <p className="font-medium text-xs">{latestChange.title}</p>
      <span className="text-[10px] text-muted-foreground">
        {latestChange.description}
      </span>
      <Button
        aria-label="Dismiss"
        className="absolute top-1 right-1 size-5 rounded-sm text-muted-foreground opacity-0 transition-opacity group-hover/latest-change:opacity-100"
        onClick={() => setIsOpen(false)}
        size="icon-sm"
        variant="ghost"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
