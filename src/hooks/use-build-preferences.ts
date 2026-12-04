import { useEffect, useState } from "react";
import {
  normalizeReasoningLevel,
  type ReasoningLevel as SharedReasoningLevel,
} from "@/lib/reasoning-effort";

export type BuildMode = "build" | "plan";
export type ReasoningLevel = SharedReasoningLevel;

const MODE_KEY = "warp:build-mode";
const REASONING_KEY = "warp:reasoning";

export function useBuildPreferences() {
  const [mode, setModeState] = useState<BuildMode>("build");
  const [reasoning, setReasoningState] = useState<ReasoningLevel>("standard");

  useEffect(() => {
    const savedMode = localStorage.getItem(MODE_KEY);
    const savedReasoning = localStorage.getItem(REASONING_KEY);
    if (savedMode === "build" || savedMode === "plan") setModeState(savedMode);
    // "max" used to be silently dropped here: a saved Max fell back to
    // standard on every reload, so the level the user picked never stuck.
    if (savedReasoning) setReasoningState(normalizeReasoningLevel(savedReasoning));
  }, []);

  function setMode(value: BuildMode) {
    setModeState(value);
    localStorage.setItem(MODE_KEY, value);
  }

  function setReasoning(value: ReasoningLevel) {
    setReasoningState(value);
    localStorage.setItem(REASONING_KEY, value);
  }

  return { mode, setMode, reasoning, setReasoning };
}