import { useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";

export type MissionType = "explore" | "commit" | "merge-pr" | "custom";
export type MissionEffort = "Low" | "Medium" | "High" | "Xhigh" | "Max";

export interface MissionConfig {
  type: MissionType;
  effort: MissionEffort;
}

export interface SlashChips {
  plan: boolean;
  compact: boolean;
  mission: MissionConfig | null;
  paused: boolean;
  closeAfter: boolean;
}

export const EMPTY_CHIPS: SlashChips = {
  plan: false,
  compact: false,
  mission: null,
  paused: false,
  closeAfter: false,
};

export interface SlashCommand {
  id: string;
  name: string;
  desc: string;
}

const CODE_COMMANDS: SlashCommand[] = [
  { id: "plan", name: "/plan", desc: "Plan before making changes" },
  { id: "mission", name: "/mission", desc: "Keep working toward a goal" },
  { id: "goal", name: "/goal", desc: "Same as /mission" },
  { id: "compact", name: "/compact", desc: "Compact this chat's context now" },
  { id: "skills", name: "/skills", desc: "Manage skills" },
  { id: "pause", name: "/pause", desc: "Pause the queue here until you resume it" },
  { id: "close", name: "/close", desc: "Close this tab once the queue finishes" },
];

// Chat mode has no mission/goal — there is no project to work toward.
const CHAT_COMMANDS: SlashCommand[] = CODE_COMMANDS.filter(
  (c) => c.id !== "mission" && c.id !== "goal",
);

const MISSION_INSTRUCTIONS: Record<MissionType, string> = {
  explore:
    "Mission (Explore): investigate and report back. Change nothing — no files, no commits, no deploys.",
  commit:
    "Mission (Commit): do the work and commit it locally. Never push to any remote.",
  "merge-pr":
    "Mission (Merge PR): do the work, commit it, open a pull request and drive it all the way to merged.",
  custom: "Mission (Custom): keep working toward the goal until it is done.",
};

/** Instruction lines the active chips add to the message when it is sent. */
export function chipsToPrefix(chips: SlashChips): string {
  const lines: string[] = [];
  if (chips.plan) {
    lines.push(
      "Plan first: research and return a step-by-step plan before making any changes. Do not change any files in this reply.",
    );
  }
  if (chips.compact) {
    lines.push(
      "First, briefly summarise our conversation so far in compact form, then continue with the request below.",
    );
  }
  if (chips.mission) {
    lines.push(MISSION_INSTRUCTIONS[chips.mission.type]);
    lines.push(`Mission effort: ${chips.mission.effort}.`);
  }
  if (chips.paused) {
    // Pausing is enforced by the send path, never by the model — but the
    // flag is recorded here too so a resumed queue knows it was paused.
    lines.push("Note: this queue was paused and resumed before sending.");
  }
  return lines.join("\n");
}

/**
 * Slash-command state for one prompt box (Code or Chat mode). The menu opens
 * only when "/" is the FIRST character; typing filters live; Arrow keys +
 * Enter select; Escape closes leaving the text; selecting never submits.
 * /skills navigates away immediately (it is the only command with no chip);
 * /goal resolves to the /mission chip.
 */
export function useSlashCommands(mode: "code" | "chat") {
  const navigate = useNavigate();
  const [chips, setChips] = useState<SlashChips>(EMPTY_CHIPS);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuQuery, setMenuQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [missionDialogOpen, setMissionDialogOpen] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;

  const allCommands = mode === "code" ? CODE_COMMANDS : CHAT_COMMANDS;

  const commands = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    if (!q) return allCommands;
    return allCommands.filter(
      (c) => c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q),
    );
  }, [allCommands, menuQuery]);

  const applyCommand = (cmd: SlashCommand, prompt: string, setPrompt: (v: string) => void) => {
    // Strip the leading "/xxx" token; keep anything typed after it.
    const rest = prompt.replace(/^\/\S*/, "").replace(/^\s+/, "");
    setMenuOpen(false);
    if (cmd.id === "skills") {
      navigate({ to: "/settings", search: { section: "skills" } });
      setPrompt(rest);
      return;
    }
    if (cmd.id === "goal" || cmd.id === "mission") {
      setChips((c) => ({
        ...c,
        mission: c.mission ?? { type: "custom", effort: "High" },
      }));
      setMissionDialogOpen(true);
      setPrompt(rest);
      return;
    }
    setChips((c) => {
      if (cmd.id === "plan") return { ...c, plan: true };
      if (cmd.id === "compact") return { ...c, compact: true };
      if (cmd.id === "pause") return { ...c, paused: true };
      if (cmd.id === "close") return { ...c, closeAfter: true };
      return c;
    });
    setPrompt(rest);
  };

  /** Call from the prompt's onChange. Returns the value to store. */
  const onPromptChange = (value: string) => {
    if (value.startsWith("/")) {
      const token = value.slice(1).split(/\s/)[0] ?? "";
      setMenuQuery(token);
      setMenuOpen(true);
      setSelected(0);
    } else if (menuOpenRef.current) {
      setMenuOpen(false);
    }
    return value;
  };

  /**
   * Call from the prompt's key handler BEFORE its own handling.
   * Returns true when the key was consumed by the menu.
   */
  const onPromptKeyDown = (
    e: React.KeyboardEvent,
    prompt: string,
    setPrompt: (v: string) => void,
  ): boolean => {
    if (!menuOpenRef.current) return false;
    if (e.key === "Escape") {
      e.preventDefault();
      setMenuOpen(false);
      return true;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, Math.max(0, commands.length - 1)));
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
      return true;
    }
    if (e.key === "Enter") {
      const cmd = commands[selected] ?? commands[0];
      if (!cmd) return false;
      e.preventDefault();
      applyCommand(cmd, prompt, setPrompt);
      return true;
    }
    return false;
  };

  const removeChip = (key: keyof SlashChips) => {
    setChips((c) => {
      if (key === "mission") return { ...c, mission: null };
      if (key === "plan") return { ...c, plan: false };
      if (key === "compact") return { ...c, compact: false };
      if (key === "paused") return { ...c, paused: false };
      return { ...c, closeAfter: false };
    });
  };

  const resumeQueue = () => setChips((c) => ({ ...c, paused: false }));

  const clearChips = () => setChips(EMPTY_CHIPS);

  return {
    chips,
    setChips,
    menuOpen,
    commands,
    selected,
    setSelected,
    missionDialogOpen,
    setMissionDialogOpen,
    onPromptChange,
    onPromptKeyDown,
    applyCommand,
    removeChip,
    resumeQueue,
    clearChips,
    sendPrefix: () => chipsToPrefix(chips),
  };
}
