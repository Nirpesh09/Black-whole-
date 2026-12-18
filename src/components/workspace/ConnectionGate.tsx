import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Plug, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getAgentConnections, CONNECTOR_META } from "@/lib/agent-connectors.functions";
import { getProjectEnvKeys } from "@/lib/project-secrets.functions";
import { requestedServices, serviceConfigured, setupChannel } from "./workspace-connections";

type Draft = { text: string; files?: FileList };
type Pending = {
  draft: Draft;
  ids: string[];
  resolve: (ok: boolean) => void;
  checking: boolean;
  opened: boolean;
};
type State = { id: string; status: "checking" | "missing" | "error" | "waiting" };

// Hold the original submission (including attachments) in this tab until setup
// is complete. No second chat message, paid follow-up or URL-carried prompt.
export function useConnectionGate(projectId: string, restore: (draft: Draft) => void) {
  const snapshot = useServerFn(getAgentConnections);
  const projectKeys = useServerFn(getProjectEnvKeys);
  const pending = useRef<Pending | null>(null);
  const [state, setState] = useState<State | null>(null);
  const finish = useCallback(
    (ok: boolean) => {
      const ticket = pending.current;
      if (!ticket) return;
      pending.current = null;
      setState(null);
      if (!ok) restore(ticket.draft);
      ticket.resolve(ok);
    },
    [restore],
  );

  const check = useCallback(async () => {
    const ticket = pending.current;
    if (!ticket || ticket.checking) return;
    ticket.checking = true;
    const id = ticket.ids[0];
    // A saved connection should pass silently. Only show a pending dialog
    // during a manual recheck or a slow lookup.
    setState((previous) => (previous ? { id, status: "checking" } : null));
    const timer = window.setTimeout(() => {
      if (pending.current === ticket) setState({ id, status: "checking" });
    }, 800);
    try {
      const [account, env] = await Promise.all([
        snapshot(),
        ticket.ids.some((p) => p === "supabase" || p === "render")
          ? projectKeys({ data: { projectId } })
          : undefined,
      ]);
      if (ticket !== pending.current) return;
      ticket.ids = ticket.ids.filter((p) => !serviceConfigured(p, account, env));
      if (!ticket.ids.length) {
        finish(true);
        return;
      }
      if (id !== ticket.ids[0]) ticket.opened = false;
      setState({ id: ticket.ids[0], status: ticket.opened ? "waiting" : "missing" });
    } catch {
      if (ticket === pending.current) setState({ id, status: "error" });
    } finally {
      window.clearTimeout(timer);
      ticket.checking = false;
    }
  }, [snapshot, projectKeys, projectId, finish]);

  useEffect(() => {
    if (!projectId) return;
    function onReturn() {
      if (!document.hidden && pending.current?.opened) void check();
    }
    const channel = setupChannel(projectId);
    if (channel)
      channel.onmessage = ({ data }) => {
        const ticket = pending.current;
        if (ticket?.opened && ticket.ids[0] === data) void check();
      };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      channel?.close();
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [check, projectId]);
  useEffect(
    () => () => {
      const ticket = pending.current;
      pending.current = null;
      ticket?.resolve(false);
    },
    [projectId],
  );

  function beforeSend(draft: Draft) {
    if (pending.current) {
      restore(draft);
      return false;
    }
    const ids = requestedServices(draft.text);
    if (!ids.length) return true;
    return new Promise<boolean>((resolve) => {
      pending.current = { ids, draft, resolve, checking: false, opened: false };
      void check();
    });
  }

  const id = state?.id ?? "";
  const label = id === "render" ? "Render" : CONNECTOR_META[id]?.label;
  const section = id === "supabase" ? "database" : id === "render" ? "secrets" : "integrations";
  const href =
    id === "github"
      ? "/agent/connectors"
      : `/workspace/${encodeURIComponent(projectId)}/settings?section=${section}&provider=${encodeURIComponent(id)}`;
  const checking = state?.status === "checking";
  const dialog = state && (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) finish(false);
      }}
    >
      <DialogContent className="um-workspace um-connect">
        <Plug aria-hidden="true" size={24} />
        <DialogTitle>
          {checking
            ? "Checking connections…"
            : state.status === "error"
              ? "Connection check unavailable"
              : "Connect " + label}
        </DialogTitle>
        <DialogDescription>
          {state.status === "error"
            ? "Check your network and project permissions, then retry."
            : checking
              ? "Your request is waiting here."
              : id === "render"
                ? "Save RENDER_API_KEY in project secrets. This only records the key and does not deploy your site."
                : "Set up " + label + " to " + CONNECTOR_META[id]?.action + "."}
        </DialogDescription>
        {!checking && (
          <>
            <p>
              Setup opens in a new tab. Return here to recheck and start your request automatically
              once configured.
            </p>
            {state.status === "waiting" && (
              <p role="status">Still waiting for {label}. Finish setup or continue without it.</p>
            )}
            <div>
              <a
                className="um-primary"
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (pending.current) pending.current.opened = true;
                }}
              >
                Open {label} setup <ExternalLink size={14} />
              </a>
              <button onClick={() => void check()}>
                <RefreshCw size={14} /> Recheck
              </button>
            </div>
            <button onClick={() => finish(true)}>Continue without setup</button>
          </>
        )}
        <button onClick={() => finish(false)}>Back to prompt</button>
      </DialogContent>
    </Dialog>
  );
  return { beforeSend, dialog };
}
