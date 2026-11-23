import type { SlashCommand } from "./useSlashCommands";
import { cn } from "@/lib/utils";

/**
 * Floating slash-command menu, rendered directly above the prompt box.
 * Rows: monospace command name left, grey description right. First item is
 * pre-selected; hover moves the selection; click selects (never submits).
 */
export function SlashMenu({
  commands,
  selected,
  onSelect,
  onHover,
}: {
  commands: SlashCommand[];
  selected: number;
  onSelect: (cmd: SlashCommand) => void;
  onHover: (index: number) => void;
}) {
  return (
    <div
      role="listbox"
      aria-label="Commands"
      className="absolute bottom-full left-0 z-30 mb-2 w-full max-w-[560px] overflow-hidden rounded-xl border border-border bg-popover shadow-[0_16px_48px_-8px_rgba(0,0,0,0.25)]"
    >
      {commands.length === 0 ? (
        <p className="px-4 py-3 text-[13px] text-muted-foreground">No matching command.</p>
      ) : (
        commands.map((cmd, i) => (
          <button
            key={cmd.id}
            type="button"
            role="option"
            aria-selected={i === selected}
            onMouseEnter={() => onHover(i)}
            onClick={() => onSelect(cmd)}
            className={cn(
              "flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left transition-colors",
              i === selected ? "bg-muted" : "hover:bg-accent",
            )}
          >
            <span className="shrink-0 font-mono text-[13px] font-medium text-foreground">
              {cmd.name}
            </span>
            <span className="truncate text-[13px] text-muted-foreground">{cmd.desc}</span>
          </button>
        ))
      )}
    </div>
  );
}
