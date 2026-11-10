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
  Terminal,
  Users,
  Zap,
} from "lucide-react";
import { WarpLogo } from "@/components/WarpLogo";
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

/**
 * 256px "Projects and chats" sidebar. All rows are real:
 * - Search opens the command palette (Ctrl+K).
 * - New chat / New project open a fresh tab in Chat / Code mode.
 * - Projects lists the user's real projects (click opens the workspace).
 * - Plan row links to real usage; Invite copies the real referral link.
 * - Apps & downloads links to the real docs pages for each surface.
 */
export interface SidebarChat {
  id: string;
  title?: string | null;
  updated_at?: string | null;
}

export function DashboardSidebar({
  projects,
  planLabel,
  onSearch,
  onNewChat,
  onNewProject,
  onCollapse,
  variant = "projects",
  chats = [],
  activeChatId = null,
  onOpenChat,
}: {
  projects: SidebarProject[];
  planLabel: string;
  onSearch: () => void;
  onNewChat: () => void;
  onNewProject: () => void;
  onCollapse: () => void;
  /** Chat mode: the list section shows chats (past threads) instead of projects. */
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

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col overflow-hidden border-r border-white/[0.08] bg-[#0A0A0B]">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <WarpLogo size={20} animated={false} />
        <span className="flex-1 truncate text-sm font-semibold text-white">Projects and chats</span>
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search chats"
          title="Search chats (Ctrl+K)"
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <Search className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {/* New chat / New project */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={onNewChat}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <MessageSquarePlus className="h-4 w-4 text-zinc-400" />
            New chat
          </button>
          <button
            type="button"
            onClick={onNewProject}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Plus className="h-4 w-4 text-zinc-400" />
            New project
          </button>
        </div>

        {/* Plan / credits */}
        <Link
          to="/usage"
          className="mt-3 flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 transition-colors hover:border-white/[0.16] hover:bg-white/[0.05]"
        >
          <Zap className="h-4 w-4 shrink-0 text-zinc-300" />
          <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-300">
            {planLabel} plan
          </span>
          <span className="shrink-0 text-xs text-zinc-500">Usage →</span>
        </Link>

        {/* Projects — or Chats in chat mode */}
        <div className="mt-5">
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">
              {variant === "chats" ? "Chats" : "Projects"}
            </span>
            <span className="text-[11px] text-zinc-600">
              {variant === "chats" ? chats.length : projects.length}
            </span>
          </div>
          {variant === "chats" ? (
            chats.length === 0 ? (
              <p className="px-2.5 py-2 text-[13px] leading-relaxed text-zinc-500">
                No chats yet — ask anything above to start one.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {chats.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onOpenChat?.(c.id)}
                      className={cn(
                        "group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]",
                        activeChatId === c.id && "bg-white/[0.08]",
                      )}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-zinc-500 group-hover:text-zinc-300" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-zinc-200 group-hover:text-white">
                          {c.title || "New chat"}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-600">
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
            <p className="px-2.5 py-2 text-[13px] leading-relaxed text-zinc-500">
              Start your first project — describe an idea above.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link
                    to="/workspace/$projectId"
                    params={{ projectId: p.id }}
                    className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-white/[0.06]"
                  >
                    <FolderKanban className="h-4 w-4 shrink-0 text-zinc-500 group-hover:text-zinc-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-zinc-200 group-hover:text-white">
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
          )}
          {variant === "chats" ? (
            <Link
              to="/agent/chat"
              className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <MessageSquare className="h-4 w-4" />
              Open Superagent chat
            </Link>
          ) : (
            <Link
              to="/projects"
              className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <FolderKanban className="h-4 w-4" />
              View all projects
            </Link>
          )}
        </div>

        {/* Invite friends — real referral link + real count */}
        <div className="mt-5 border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={copyInviteLink}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
            title="Copy your invite link"
          >
            <Users className="h-4 w-4 shrink-0 text-zinc-400" />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-medium text-zinc-200">Invite friends</span>
              <span className="block text-[11px] text-zinc-500">
                {referral?.invitedCount ?? 0} joined — you both earn free runs
              </span>
            </span>
            {copied ? (
              <Check className="h-4 w-4 shrink-0 text-white" />
            ) : (
              <Copy className="h-4 w-4 shrink-0 text-zinc-500" />
            )}
          </button>
        </div>

        {/* Apps & downloads */}
        <div className="mt-5 border-t border-white/[0.06] pt-4">
          <p className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-zinc-500">
            Apps &amp; downloads
          </p>
          <Link
            to="/docs/getting-started"
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-zinc-300",
              "transition-colors hover:bg-white/[0.06] hover:text-white",
            )}
          >
            <Monitor className="h-4 w-4 shrink-0 text-zinc-400" />
            Desktop app
            <span className="ml-auto text-[11px] text-zinc-600">Web app</span>
          </Link>
          <Link
            to="/docs/api-keys"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Terminal className="h-4 w-4 shrink-0 text-zinc-400" />
            Command line
            <span className="ml-auto text-[11px] text-zinc-600">API keys</span>
          </Link>
          <Link
            to="/docs/getting-started"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-zinc-400" />
            Mobile app
            <span className="ml-auto text-[11px] text-zinc-600">Add to home screen</span>
          </Link>
          <p className="flex items-start gap-2 px-2.5 pb-1 pt-2 text-[11px] leading-relaxed text-zinc-600">
            <Download className="mt-0.5 h-3 w-3 shrink-0" />
            Black Whole runs as a web app on every device — no install needed.
          </p>
        </div>
      </div>
    </aside>
  );
}
