import { useCallback, useEffect, useState, type SetStateAction } from "react";

/** Keep an unsent draft through reloads without mixing different projects. */
export function useProjectDraft(projectId: string) {
  const [draft, setDraft] = useState({ projectId: "", value: "" });
  useEffect(() => {
    let value = "";
    try {
      value = sessionStorage.getItem(`blackwhole:draft:${projectId}`) ?? "";
    } catch {
      // The composer remains usable when browser storage is disabled.
    }
    setDraft({ projectId, value });
  }, [projectId]);
  useEffect(() => {
    if (draft.projectId !== projectId) return;
    try {
      const key = `blackwhole:draft:${projectId}`;
      if (draft.value) sessionStorage.setItem(key, draft.value);
      else sessionStorage.removeItem(key);
    } catch {
      // In-memory editing still works when storage is full or unavailable.
    }
  }, [draft, projectId]);
  const setValue = useCallback(
    (next: SetStateAction<string>) => {
      setDraft((current) => {
        const value = current.projectId === projectId ? current.value : "";
        return { projectId, value: typeof next === "function" ? next(value) : next };
      });
    },
    [projectId],
  );
  return [draft.projectId === projectId ? draft.value : "", setValue] as const;
}
