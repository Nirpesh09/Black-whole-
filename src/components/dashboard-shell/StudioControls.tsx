import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  ChevronDown,
  Gamepad2,
  Globe,
  Github,
  Hammer,
  LayoutTemplate,
  ListChecks,
  Monitor,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Target,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { openCommandPalette } from "@/components/dashboard-v3/command-palette";
import type { BuildMode } from "@/hooks/use-build-preferences";
import type { OsKind } from "@/lib/os-mode";
import { OS_KINDS } from "@/lib/os-mode";
import { BUILD_TYPE_OPTIONS } from "@/components/ui/RectanglePromptBar";
const targets = [...BUILD_TYPE_OPTIONS.filter((t) => t.id !== "os"), ...OS_KINDS];
export function StudioControls({
  type,
  os,
  mode,
  selectType,
  selectOs,
  selectMode,
  onMission,
  onChat,
  onGame,
  onGithub,
  onPlan,
  planFirst,
}: {
  type: string;
  os: OsKind;
  mode: BuildMode;
  selectType: (type: string) => void;
  selectOs: (os: OsKind) => void;
  selectMode: (mode: BuildMode) => void;
  onMission: () => void;
  onChat: () => void;
  onGame: () => void;
  onGithub?: () => void;
  onPlan: () => void;
  planFirst: boolean;
}) {
  const [menu, setMenu] = useState<"add" | "agent" | null>(null);
  const value = type === "os" ? os : type;
  const Icon =
    value === "web"
      ? Globe
      : value === "landing"
        ? LayoutTemplate
        : value === "windows"
          ? Monitor
          : Smartphone;
  return (
    <>
      <Popover open={menu === "add"} onOpenChange={(v) => setMenu(v ? "add" : null)}>
        <PopoverTrigger asChild>
          <button type="button" className="bwd-add" aria-label="Project actions">
            <Plus />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={10}
          className="bw-studio bwd-menu"
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onMission();
            }}
          >
            <Target />
            Set mission
          </button>
          <button
            type="button"
            aria-pressed={planFirst}
            onClick={() => {
              setMenu(null);
              onPlan();
            }}
          >
            <ListChecks />
            {planFirst ? "Remove plan first" : "Plan first"}
          </button>
          {onGithub && (
            <button
              type="button"
              onClick={() => {
                setMenu(null);
                onGithub();
              }}
            >
              <Github />
              <span>Import from GitHub</span>
            </button>
          )}
          <Link to="/templates">
            <LayoutTemplate />
            Templates
          </Link>
          <Link to="/settings" search={{ section: "skills" }}>
            <Sparkles />
            Manage skills
          </Link>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              openCommandPalette();
            }}
          >
            <Search />
            Quick actions
          </button>
        </PopoverContent>
      </Popover>
      <Popover open={menu === "agent"} onOpenChange={(v) => setMenu(v ? "agent" : null)}>
        <PopoverTrigger asChild>
          <button type="button" className="bwd-agent">
            <Bot />
            Normal Agent
            <ChevronDown />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={10} className="bw-studio bwd-menu">
          <button type="button" aria-pressed onClick={() => setMenu(null)}>
            <Bot />
            Normal Agent
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onChat();
            }}
          >
            <Sparkles />
            Superagent
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              onGame();
            }}
          >
            <Gamepad2 />
            Game Builder
          </button>
        </PopoverContent>
      </Popover>
      <label className="bwd-select bwd-target" title={targets.find((t) => t.id === value)?.label}>
        <Icon />
        <span>
          {type === "web"
            ? "Web app"
            : type === "mobile"
              ? "Mobile app"
              : type === "landing"
                ? "Landing page"
                : os === "windows"
                  ? "Windows OS"
                  : "Android OS"}
        </span>
        <ChevronDown />
        <select
          aria-label="Project type"
          value={value}
          onChange={(e) => {
            const id = e.target.value;
            if (id === "windows" || id === "android") {
              selectOs(id);
              selectType("os");
            } else selectType(id);
          }}
        >
          {targets.map((t) => (
            <option key={t.id} title={t.hint} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="bwd-select bwd-intent">
        {mode === "plan" ? <ListChecks /> : <Hammer />}
        {mode === "plan" ? "Plan" : "Build"}
        <ChevronDown />
        <select
          aria-label="Build mode"
          value={mode}
          onChange={(e) => selectMode(e.target.value === "plan" ? "plan" : "build")}
        >
          <option value="build">Build</option>
          <option value="plan">Plan</option>
        </select>
      </label>
    </>
  );
}
