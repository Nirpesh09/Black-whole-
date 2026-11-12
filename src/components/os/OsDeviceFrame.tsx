import type { ReactNode } from "react";
import { Maximize2, Monitor, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { OS_KINDS, type OsKind } from "@/lib/os-mode";

/**
 * Device frames for the OS preview. The OS itself renders inside the
 * iframe (children) — the frame is only the hardware around it: a phone
 * shell for Android (rounded body, notch, home indicator) and a desktop
 * window for Windows (title bar, traffic dots, title). The frame chrome
 * stays black/white like the rest of the builder; the OS inside is the
 * user's product and keeps its own colours.
 */
export function OsDeviceFrame({
  kind,
  title,
  children,
  onOpenFull,
  className,
}: {
  kind: OsKind;
  /** The OS / project name shown in the frame chrome. */
  title: string;
  children: ReactNode;
  /** Opens the OS full-screen in its frame (the /os/$projectId route). */
  onOpenFull?: () => void;
  className?: string;
}) {
  if (kind === "android") {
    return (
      <div
        className={cn("flex h-full w-[390px] max-w-full flex-col", className)}
        role="group"
        aria-label={`Android phone preview — ${title}`}
      >
        {/* Phone body */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[2.75rem] border border-border bg-black shadow-2xl">
          {/* Notch / dynamic island */}
          <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-black ring-1 ring-white/10" />
          {/* The OS */}
          <div className="min-h-0 flex-1 overflow-hidden rounded-[2.5rem] bg-white">
            {children}
          </div>
          {/* Home indicator */}
          <div className="pointer-events-none absolute bottom-1.5 left-1/2 z-20 h-1 w-28 -translate-x-1/2 rounded-full bg-white/70 mix-blend-difference" />
        </div>
        {onOpenFull && (
          <button
            type="button"
            onClick={onOpenFull}
            className="mt-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Open the phone full screen
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn("flex h-full w-full flex-col", className)}
      role="group"
      aria-label={`Windows desktop preview — ${title}`}
    >
      {/* Desktop window chrome */}
      <div className="flex h-10 shrink-0 items-center gap-3 border border-b-0 border-border bg-card px-3">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="h-3 w-3 rounded-full border border-border bg-background" />
          <span className="h-3 w-3 rounded-full border border-border bg-background" />
          <span className="h-3 w-3 rounded-full border border-border bg-background" />
        </div>
        <span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-medium text-muted-foreground">
          <Monitor className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{title}</span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {onOpenFull && (
            <button
              type="button"
              onClick={onOpenFull}
              aria-label="Open the OS full screen"
              title="Open full screen"
              className="flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      </div>
      {/* The OS */}
      <div className="min-h-0 flex-1 overflow-hidden border border-border bg-white">{children}</div>
    </div>
  );
}

/**
 * Phone / Desktop switch for an OS preview — the same segmented style as
 * the prompt bar's build-type control. A real control: it changes which
 * frame the OS is shown in.
 */
export function OsFrameToggle({
  kind,
  onChange,
}: {
  kind: OsKind;
  onChange: (kind: OsKind) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Preview frame"
      className="flex h-7 shrink-0 items-center border border-border bg-secondary p-0.5"
    >
      {OS_KINDS.map((k) => {
        const active = kind === k.id;
        const Icon = k.id === "android" ? Smartphone : Monitor;
        return (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={`Show the OS in a ${k.label}`}
            aria-label={k.label}
            onClick={() => onChange(k.id)}
            className={cn(
              "flex h-6 items-center gap-1 px-2 text-[12px] font-medium transition-colors",
              active
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            {k.short}
          </button>
        );
      })}
    </div>
  );
}
