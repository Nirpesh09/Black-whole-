import { useEffect } from "react";
import { Command } from "cmdk";
import { useNavigate } from "@tanstack/react-router";
import {
  MessageSquare,
  Plug,
  Folder,
  Brain,
  Settings as SettingsIcon,
  Plus,
  Zap,
  Search,
} from "lucide-react";

export type PaletteThread = { id: string; title: string | null };

const PAGES = [
  { label: "Plugins", to: "/agent/connectors", icon: Plug },
  { label: "Files", to: "/agent/files", icon: Folder },
  { label: "Memory", to: "/agent/memory", icon: Brain },
  { label: "Settings", to: "/agent/settings", icon: SettingsIcon },
] as const;

/**
 * CommandPalette — real fuzzy-search overlay (Cmd/Ctrl+K) to jump to any thread,
 * page, or action. Built on cmdk; not a stub.
 */
export function CommandPalette({
  open,
  onClose,
  threads,
  onNewChat,
}: {
  open: boolean;
  onClose: () => void;
  threads: PaletteThread[];
  onNewChat: () => void;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const go = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]"
      style={{ background: "rgba(26,26,26,0.35)", backdropFilter: "blur(2px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl duration-200 animate-in fade-in-0 zoom-in-95"
        style={{ borderColor: "#E5E5E0", background: "#FFFFFF" }}
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Command palette" className="w-full">
          <div className="flex items-center gap-2 border-b px-4" style={{ borderColor: "#E5E5E0" }}>
            <Search className="h-4 w-4" style={{ color: "#9A9A94" }} />
            <Command.Input
              autoFocus
              placeholder="Search threads, pages, actions…"
              className="w-full bg-transparent py-3.5 text-sm outline-none"
              style={{ color: "#1A1A1A" }}
            />
          </div>
          <Command.List className="max-h-[50vh] overflow-y-auto p-2">
            <Command.Empty className="px-3 py-6 text-center text-sm" style={{ color: "#9A9A94" }}>
              No results found.
            </Command.Empty>

            <Command.Group heading="Actions" className="cmdk-group">
              <PaletteItem onSelect={() => go(onNewChat)} icon={Plus} label="New chat" accent />
            </Command.Group>

            <Command.Group heading="Pages" className="cmdk-group">
              {PAGES.map((pg) => (
                <PaletteItem
                  key={pg.to}
                  icon={pg.icon}
                  label={pg.label}
                  onSelect={() => go(() => navigate({ to: pg.to }))}
                />
              ))}
            </Command.Group>

            {threads.length > 0 && (
              <Command.Group heading="Conversations" className="cmdk-group">
                {threads.map((t) => (
                  <PaletteItem
                    key={t.id}
                    icon={MessageSquare}
                    label={t.title || "New chat"}
                    onSelect={() =>
                      go(() =>
                        navigate({ to: "/agent/$threadId", params: { threadId: t.id } }),
                      )
                    }
                  />
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
      <style>{`
        .cmdk-group [cmdk-group-heading] {
          padding: 6px 10px 4px;
          font-size: 11px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #9A9A94;
        }
        [cmdk-item][data-selected="true"] { background: #F3F3F1; }
      `}</style>
    </div>
  );
}

function PaletteItem({
  icon: Icon,
  label,
  onSelect,
  accent,
}: {
  icon: typeof Zap;
  label: string;
  onSelect: () => void;
  accent?: boolean;
}) {
  return (
    <Command.Item
      value={label}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition"
      style={{ color: accent ? "#6366F1" : "#1A1A1A" }}
    >
      <Icon className="h-4 w-4" style={{ color: accent ? "#6366F1" : "#6B6B6B" }} />
      {label}
    </Command.Item>
  );
}
