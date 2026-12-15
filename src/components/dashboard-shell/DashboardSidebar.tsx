import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Copy,
  Download,
  FolderKanban,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  PanelLeftClose,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Terminal,
  Users,
  Zap,
} from "lucide-react";
import { LayoutDashboard, LayoutGrid, Blocks, BookOpen, Settings, Gift, Star } from "lucide-react";
import { FableCreditsCard } from "@/components/agent/FableCreditsCard";
import { getReferralInfo } from "@/lib/user.functions";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface SidebarProject {
  id: string;
  name?: string | null;
  prompt?: string | null;
  updated_at?: string | null;
}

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

export interface SidebarChat {
  id: string;
  title?: string | null;
  updated_at?: string | null;
}

export function DashboardSidebar({
  projects,
  projectCount,
  planLabel,
  onSearch,
  onNewChat,
  onNewProject,
  onCollapse,
  starred,
  onStar,
  variant = "projects",
  chats = [],
  activeChatId = null,
  onOpenChat,
}: {
  projects: SidebarProject[];
  projectCount?: number;
  planLabel: string;
  onSearch: () => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onCollapse: () => void;
  starred: string[];
  onStar: (id: string) => void;
  /** Superagent mode: the list section shows chats (past threads) instead of projects. */
  variant?: "projects" | "chats";
  chats?: SidebarChat[];
  activeChatId?: string | null;
  onOpenChat?: (threadId: string) => void;
}) {
  const getReferral = useServerFn(getReferralInfo);
  const { data: referral } = useQuery({
    queryKey: ["referral"],
    queryFn: () => getReferral(),
  });
  const [copied, setCopied] = useState(false);

  const inviteLink =
    referral?.code && typeof window !== "undefined"
      ? `${window.location.origin}/auth?ref=${referral.code}`
      : "";

  const copyInviteLink = async () => {
    if (!inviteLink) {
      toast.error("Invite link isn't ready yet — try again in a moment.");
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      toast.error("Could not copy the invite link.");
      return;
    }
    setCopied(true);
    toast.success("Invite link copied!");
    window.setTimeout(() => setCopied(false), 1500);
  };

  const mobileDone = () => {
    if (window.matchMedia("(max-width: 950px)").matches) onCollapse();
  };
  const isChat = variant === "chats";
  const pinned = projects.filter((p) => starred.includes(p.id));
  const nav = [
    { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
    { label: "Projects", to: "/projects", icon: FolderKanban },
    { label: "Templates", to: "/templates", icon: LayoutGrid },
    { label: "Integrations", to: "/agent/connectors", icon: Blocks },
  ] as const;
  return (
    <aside className="bwd-nav">
      <div className="bwd-brand">
        <Link to="/dashboard" onClick={mobileDone}>
          <img src="/studio/bw.svg" width="40" height="19" alt="" />
          Black Whole
        </Link>
        <button
          type="button"
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          onClick={onCollapse}
        >
          <PanelLeftClose />
        </button>
      </div>
      <div className="bwd-scroll">
        <button
          type="button"
          className="bwd-new"
          onClick={() => {
            onNewProject();
            mobileDone();
          }}
        >
          <Plus />
          New project<kbd>⇧ N</kbd>
        </button>
        <nav aria-label="Primary">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={mobileDone}
              className={item.to === "/dashboard" && !isChat ? "is-active" : ""}
            >
              <item.icon />
              {item.label}
              {item.to === "/projects" && projectCount !== undefined && (
                <span className="bwd-total">{projectCount.toLocaleString()}</span>
              )}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              onNewChat();
              mobileDone();
            }}
            className={isChat ? "is-active" : ""}
          >
            <MessageSquarePlus />
            New Superagent chat
          </button>
        </nav>
        {/* Projects — or Superagent chats in Superagent mode */}
        <div className="bwd-projects">
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              {variant === "chats" && <Sparkles className="h-3.5 w-3.5" />}
              {isChat ? "Superagent" : pinned.length ? "Starred & recent" : "Recent projects"}
            </span>
            <span className="text-[11px] text-muted-foreground">
              <button
                type="button"
                title="Search (Ctrl K)"
                aria-label="Search projects and chats"
                onClick={() => {
                  mobileDone();
                  onSearch();
                }}
              >
                <Search size={15} />
              </button>
            </span>
          </div>
          {variant === "chats" ? (
            chats.length === 0 ? (
              <p className="px-2.5 py-2 text-[13px] leading-relaxed text-muted-foreground">
                No Superagent chats yet — ask anything above to start one.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {chats.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChat?.(c.id);
                        mobileDone();
                      }}
                      className={cn(
                        "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent",
                        activeChatId === c.id && "bg-accent",
                      )}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-foreground group-hover:text-foreground">
                          {c.title || "New Superagent chat"}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {relativeTime(c.updated_at)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : projects.length === 0 ? (
            <p className="px-2.5 py-2 text-[13px] leading-relaxed text-muted-foreground">
              Start your first project — describe an idea above.
            </p>
          ) : (
            <ul>
              {[...pinned, ...projects.filter((p) => !starred.includes(p.id))].map((p) => {
                const selected = starred.includes(p.id);
                return (
                  <li className="bwd-item" key={p.id}>
                    <Link
                      title={projectTitle(p) + " · " + relativeTime(p.updated_at)}
                      to="/workspace/$projectId"
                      params={{ projectId: p.id }}
                    >
                      <span>{projectTitle(p).slice(0, 1).toUpperCase()}</span>
                      <span className="truncate">{projectTitle(p)}</span>
                    </Link>
                    <button
                      type="button"
                      title={selected ? "Unstar project" : "Star in this browser"}
                      aria-label={(selected ? "Unstar " : "Star ") + projectTitle(p)}
                      aria-pressed={selected}
                      onClick={() => onStar(p.id)}
                    >
                      <Star size={14} fill={selected ? "currentColor" : "none"} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="bwd-bottom">
          <nav aria-label="Account and resources">
            <Link to="/usage">
              <Zap />
              {planLabel} plan <span className="ml-auto text-xs">Usage</span>
            </Link>
            <Link to="/chat">
              <MessageSquare />
              Chat
            </Link>
            <Link to="/badges">
              <Gift />
              Earn badges
            </Link>
            <Link to="/docs">
              <BookOpen />
              Docs &amp; guides
            </Link>
            <Link to="/settings">
              <Settings />
              Settings
            </Link>
          </nav>
          <details>
            <summary>Invite friends &amp; resources</summary>
            {/* Invite friends — real referral link + real count */}
            <div className="mt-5 border-t border-border pt-4">
              <button
                type="button"
                onClick={copyInviteLink}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent"
                title="Copy your invite link"
              >
                <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-foreground">
                    Invite friends
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {referral?.invitedCount ?? 0} joined — you both earn free runs
                  </span>
                </span>
                {copied ? (
                  <Check className="h-4 w-4 shrink-0 text-foreground" />
                ) : (
                  <Copy className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}
              </button>
            </div>

            {/* Docs & guides */}
            <div className="mt-5 border-t border-border pt-4">
              <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Docs &amp; guides
              </p>
              <Link
                to="/docs/getting-started"
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground",
                  "transition-colors hover:bg-accent hover:text-foreground",
                )}
              >
                <Monitor className="h-4 w-4 shrink-0 text-muted-foreground" />
                Getting started
                <span className="ml-auto text-[11px] text-muted-foreground">Guide</span>
              </Link>
              <Link
                to="/docs/secrets"
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Terminal className="h-4 w-4 shrink-0 text-muted-foreground" />
                API keys
                <span className="ml-auto text-[11px] text-muted-foreground">Secrets</span>
              </Link>
              <Link
                to="/docs/getting-started"
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Smartphone className="h-4 w-4 shrink-0 text-muted-foreground" />
                Add to home screen
                <span className="ml-auto text-[11px] text-muted-foreground">Guide</span>
              </Link>
              <p className="flex items-start gap-2 px-2.5 pb-1 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                <Download className="mt-0.5 h-3 w-3 shrink-0" />
                Black Whole runs as a web app on every device — no install needed.
              </p>
            </div>
          </details>
        </div>
        {/* Fable balance — Ultra + staff only; renders nothing for
            everyone else (the card gates itself on the same access
            check as the picker). */}
        <FableCreditsCard />
      </div>
    </aside>
  );
}
