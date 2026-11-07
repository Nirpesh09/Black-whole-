import { useEffect, useState } from "react";

export type BuildMode = "build" | "plan";
export type ReasoningLevel = "standard" | "deep" | "expert" | "max";

const MODE_KEY = "warp:build-mode";
const REASONING_KEY = "warp:reasoning";

export function useBuildPreferences() {
  const [mode, setModeState] = useState<BuildMode>("build");
  const [reasoning, setReasoningState] = useState<ReasoningLevel>("standard");

  useEffect(() => {
    const savedMode = localStorage.getItem(MODE_KEY);
    const savedReasoning = localStorage.getItem(REASONING_KEY);
    if (savedMode === "build" || savedMode === "plan") setModeState(savedMode);
    if (savedReasoning === "standard" || savedReasoning === "deep" || savedReasoning === "expert") {
      setReasoningState(savedReasoning);
    }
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