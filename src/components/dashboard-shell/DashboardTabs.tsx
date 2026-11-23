import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type DashboardTabMode = "code" | "chat";

export interface DashboardTab {
  id: string;
  title: string;
  mode: DashboardTabMode;
  /** Chat tabs: the persisted agent thread this tab is talking in (null = new). */
  threadId?: string | null;
}

/**
 * Tab strip for the dashboard workspace. Tabs are local to this dashboard
 * visit: "+" opens a fresh tab, × closes one (closing the last tab opens a
 * fresh "New chat" tab so the strip is never empty), clicking switches.
 * The active tab's mode drives the Code/Chat toggle and the hero.
 */
export function DashboardTabs({
  tabs,
  activeId,
  onSelect,
  onClose,
  onNew,
}: {
  tabs: DashboardTab[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Dashboard tabs"
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            className={cn(
              "group flex h-8 max-w-[180px] shrink-0 items-center gap-1 rounded-md border px-2.5 text-[13px]",
              active
                ? "border-foreground/30 bg-muted text-foreground"
                : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(tab.id)}
              className="min-w-0 flex-1 truncate text-left"
              title={tab.title}
            >
              {tab.title}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
              aria-label={`Close tab ${tab.title}`}
              title="Close tab"
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-zinc-600 transition-colors hover:bg-accent hover:text-foreground",
                !active && "opacity-0 group-hover:opacity-100",
              )}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={onNew}
        aria-label="New tab"
        title="New tab"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
