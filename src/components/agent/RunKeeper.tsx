// RunKeeper — keeps the agent working while the user is away from the chat.
//
// Mounted in the authenticated layout, so it lives on EVERY signed-in page.
// Every 10s (and whenever the tab becomes visible or regains focus) it asks
// the server which of this user's runs are still "running" with no live
// drain, and re-attaches a drain to each of them. The drain runs inside the
// keeper's own long-lived request, so the agent continues where it stopped
// instead of sitting paused until the user reopens that project's chat.
//
// The request is held open on purpose (the platform keeps server work alive
// only inside an open request), and it is cancelled when the tab goes away —
// nothing here changes how runs start or how they finish.
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const CHECK_EVERY_MS = 10_000;

type LiveRun = {
  id: string;
  project_id?: string;
  drainAlive?: boolean;
  progress?: { executor?: string };
};

export function RunKeeper() {
  const tokenRef = useRef<string | null>(null);
  const drainingRef = useRef<Set<string>>(new Set());
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    let alive = true;

    const getToken = async (): Promise<string | null> => {
      if (tokenRef.current) return tokenRef.current;
      const { data } = await supabase.auth.getSession();
      tokenRef.current = data.session?.access_token ?? null;
      return tokenRef.current;
    };

    /** Hold the resume SSE open; the drain dies with the request. */
    const hold = async (run: LiveRun) => {
      if (!run.project_id || drainingRef.current.has(run.id)) return;
      const token = await getToken();
      if (!token) return;
      drainingRef.current.add(run.id);
      const controller = new AbortController();
      controllersRef.current.set(run.id, controller);
      try {
        const res = await fetch("/api/agent-background", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ projectId: run.project_id, resumeRunId: run.id }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        // Drain the stream (it carries the run envelope + pings) so the
        // server-side drain keeps running under this request.
        for (;;) {
          const { done } = await reader.read();
          if (done || !alive) break;
        }
      } catch {
        /* tab closed, network blip, or the run finished — all fine */
      } finally {
        drainingRef.current.delete(run.id);
        controllersRef.current.delete(run.id);
      }
    };

    const check = async () => {
      if (!alive || typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const token = await getToken();
      if (!token) return;
      try {
        const res = await fetch("/api/agent-background?status=running", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const json = (await res.json()) as { runs?: LiveRun[] };
        for (const run of json.runs ?? []) {
          if (!run.drainAlive && run.progress?.executor !== "server") void hold(run);
        }
      } catch {
        /* best-effort */
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      for (const c of controllersRef.current.values()) c.abort();
      controllersRef.current.clear();
      drainingRef.current.clear();
    };
  }, []);

  return null;
}
