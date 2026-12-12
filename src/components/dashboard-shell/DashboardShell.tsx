import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Clock,
  Code2,
  FileCode2,
  FolderKanban,
  Gamepad2,
  Lock,
  PanelLeftOpen,
  PanelRight,
  Sparkles,
  SquareTerminal,
  X,
} from "lucide-react";
import { IconRail } from "./IconRail";
import { DashboardTabs, type DashboardTab, type DashboardTabMode } from "./DashboardTabs";
import type { SidebarProject } from "./DashboardSidebar";
import { useIdentity, UserAvatar } from "@/components/identity/user-identity";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

type RightPanel = "files" | "details" | null;

function projectTitle(p: SidebarProject): string {
  if (p.name && p.name !== "New Project") return p.name;
  if (p.prompt) {
    const words = p.prompt.trim().split(/\s+/).slice(0, 6).join(" ");
    return words.length > 42 ? words.slice(0, 42) + "…" : words;
  }
  return "Untitled project";
}

function relativeTime(iso?: string | null): string {
  if (!iso) return "just now";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "just now";
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

/**
 * Freebuff-style dashboard shell in Black Whole black/white: 48px icon rail,
 * 256px sidebar, top bar with Code/Superagent toggle + tab strip + layout toggles,
 * toggleable right panel (Files / Details) and bottom terminal panel.
 * The panels show real data where it exists and honest empty states where a
 * chat hasn't started yet — the same pattern Freebuff itself uses.
 */
export function DashboardShell({
  avatar,
  renderSidebar,
  mode,
  onModeChange,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onNewTab,
  projects,
  planLabel,
  onGameMode,
  gameLocked,
  onFocusPrompt,
  chatMode = false,
  children,
}: {
  avatar: ReactNode;
  renderSidebar: (opts: { onCollapse: () => void }) => ReactNode;
  mode: DashboardTabMode;
  onModeChange: (mode: DashboardTabMode) => void;
  tabs: DashboardTab[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: () => void;
  projects: SidebarProject[];
  planLabel: string;
  onGameMode?: () => void;
  gameLocked?: boolean;
  onFocusPrompt: () => void;
  /** Superagent mode: only the right-panel toggle shows top-right. */
  chatMode?: boolean;
  children: ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const ident = useIdentity();
  const { user } = useAuth();

  const toggleRightPanel = (panel: Exclude<RightPanel, null>) =>
    setRightPanel((current) => (current === panel ? null : panel));

  // Ctrl/⌘+B toggles the sidebar (listed in Settings → Keyboard shortcuts).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "b") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      )
        return;
      e.preventDefault();
      setSidebarCollapsed((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="bw-dashboard flex h-screen w-full overflow-hidden bg-background text-foreground">
      <IconRail avatar={avatar} />
      {!sidebarCollapsed && renderSidebar({ onCollapse: () => setSidebarCollapsed(true) })}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar: Code/Superagent toggle, tab strip, layout toggles */}
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-3">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {/* Code / Superagent segmented toggle */}
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="flex shrink-0 items-center rounded-full border border-border bg-muted p-1"
          >
            {(
              [
                { id: "code", label: "Code", icon: Code2 },
                { id: "chat", label: "Superagent", icon: Sparkles },
              ] as const
            ).map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onModeChange(m.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <m.icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <DashboardTabs
            tabs={tabs}
            activeId={activeTabId}
            onSelect={onSelectTab}
            onClose={onCloseTab}
            onNew={onNewTab}
          />

          {onGameMode && !chatMode && (
            <button
              type="button"
              onClick={onGameMode}
              title={gameLocked ? "Game Builder — Pro feature" : "Game Builder"}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Game</span>
              {gameLocked && <Lock className="h-3 w-3 text-amber-500" />}
            </button>
          )}

          {/* Layout toggles — Superagent mode keeps only the right panel */}
          <div className="flex shrink-0 items-center gap-1">
            {!chatMode && (
              <button
                type="button"
                onClick={() => toggleRightPanel("files")}
                aria-label="Toggle files panel"
                aria-pressed={rightPanel === "files"}
                title="Files"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-foreground",
                  rightPanel === "files" ? "bg-accent text-foreground" : "text-muted-foreground",
                )}
              >
                <FileCode2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleRightPanel("details")}
              aria-label="Toggle details panel"
              aria-pressed={rightPanel === "details"}
              title="Details"
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-foreground",
                rightPanel === "details" ? "bg-accent text-foreground" : "text-muted-foreground",
              )}
            >
              <PanelRight className="h-4 w-4" />
            </button>
            {!chatMode && (
              <button
                type="button"
                onClick={() => setTerminalOpen((v) => !v)}
                aria-label="Toggle terminal"
                aria-pressed={terminalOpen}
                title="Terminal"
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-foreground",
                  terminalOpen ? "bg-accent text-foreground" : "text-muted-foreground",
                )}
              >
                <SquareTerminal className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {/* Workspace + right panel */}
        <div className="flex min-h-0 flex-1">
          <main className="relative min-w-0 flex-1 overflow-y-auto">{children}</main>

          {rightPanel && (
            <aside className="flex w-80 shrink-0 flex-col overflow-hidden border-l border-border bg-background">
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
                <span className="text-sm font-semibold text-foreground">
                  {rightPanel === "files" ? "Files" : "Details"}
                </span>
                <button
                  type="button"
                  onClick={() => setRightPanel(null)}
                  aria-label="Close panel"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3">
                {rightPanel === "files" ? (
                  projects.length === 0 ? (
                    <p className="px-1 py-3 text-[13px] leading-relaxed text-muted-foreground">
                      No projects yet. Send a message to start your first project — its files will
                      show up here.
                    </p>
                  ) : (
                    <ul className="space-y-0.5">
                      {projects.map((p) => (
                        <li key={p.id}>
                          <Link
                            to="/workspace/$projectId"
                            params={{ projectId: p.id }}
                            className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-accent"
                          >
                            <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] text-foreground group-hover:text-foreground">
                                {projectTitle(p)}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-600">
                                <Clock className="h-3 w-3" />
                                {relativeTime(p.updated_at)}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted p-3">
                      <UserAvatar identity={ident} size={38} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {ident.displayName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {user?.email ?? "Personal workspace"}
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-border bg-muted p-3 text-[13px]">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Plan</span>
                        <span className="font-medium text-foreground">{planLabel}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-muted-foreground">Projects</span>
                        <span className="font-medium text-foreground">{projects.length}</span>
                      </div>
                    </div>
                    <nav className="space-y-0.5">
                      {[
                        { label: "View all projects", to: "/projects" },
                        { label: "Profile", to: "/profile" },
                        { label: "Usage", to: "/usage" },
                        { label: "Badges", to: "/badges" },
                        { label: "Settings", to: "/settings" },
                      ].map((l) => (
                        <Link
                          key={l.to}
                          to={l.to}
                          className="block rounded-lg px-2.5 py-2 text-[13px] text-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          {l.label}
                        </Link>
                      ))}
                    </nav>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Terminal */}
        {terminalOpen && (
          <section className="flex h-60 shrink-0 flex-col border-t border-border bg-background">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-4">
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <SquareTerminal className="h-4 w-4 text-muted-foreground" />
                Terminal
              </span>
              <button
                type="button"
                onClick={() => setTerminalOpen(false)}
                aria-label="Close terminal"
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                No active build in this tab. Start a project above and the build log shows up here.
              </p>
              <button
                type="button"
                onClick={onFocusPrompt}
                className="rounded-md bg-foreground px-4 py-2 text-[13px] font-semibold text-black transition-opacity hover:opacity-90"
              >
                Start building
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
