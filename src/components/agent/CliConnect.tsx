import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { listCliConnections, connectCli, disconnectCli } from "@/lib/cli-connections.functions";
import { useSubscription } from "@/hooks/useSubscription";
import { useIdentity } from "@/components/identity/user-identity";

/**
 * Owner-only demo: run the workspace on your own CLI subscription.
 *
 * Codex and Antigravity both keep a token on disk after their own login. Paste
 * it once and the agent runs on that subscription — no house keys, and nothing
 * is charged to the account's credits.
 */
export function CliConnect({
  onModels,
  onChanged,
  assumeOwner = false,
}: {
  onModels?: (models: string[]) => void;
  onChanged?: () => void;
  /**
   * The caller has already gated this on the owner (the prompt bar only
   * renders the CLI chip for the owner). Without this, CliConnect re-checked
   * ownership on its own identity signal, and when the two disagreed the
   * popover opened as an empty box — the chip showed, the panel did not.
   */
  assumeOwner?: boolean;
}) {
  const { isPro, isPremium } = useSubscription();
  const identity = useIdentity();
  const owner = assumeOwner || identity.tier === "owner" || isPro || isPremium;
  const list = useServerFn(listCliConnections);
  const connect = useServerFn(connectCli);
  const disconnect = useServerFn(disconnectCli);
  const qc = useQueryClient();

  const [open, setOpen] = useState<"codex" | "antigravity" | null>(null);
  const [token, setToken] = useState("");

  const { data: connections = [] } = useQuery({
    queryKey: ["cliConnections"],
    queryFn: () => list(),
    enabled: owner,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: (cli: "codex" | "antigravity") => connect({ data: { cli, token: token.trim() } }),
    onSuccess: (r) => {
      toast.success(`Connected — ${r.models.length} models available`);
      onModels?.(r.models);
      setOpen(null);
      setToken("");
      qc.invalidateQueries({ queryKey: ["cliConnections"] });
      onChanged?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not connect that CLI"),
  });

  const remove = useMutation({
    mutationFn: (cli: "codex" | "antigravity") => disconnect({ data: { cli } }),
    onSuccess: () => {
      toast.success("Disconnected");
      qc.invalidateQueries({ queryKey: ["cliConnections"] });
      onChanged?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not disconnect"),
  });

  if (!owner) return null;

  const card = (cli: "codex" | "antigravity", title: string, hint: string) => {
    const row = connections.find((c) => c.cli === cli);
    const busy = mutation.isPending && mutation.variables === cli;
    return (
      <div key={cli} className="rounded-xl border border-border/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-foreground">{title}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {row ? `${row.models.length} models · ${row.account ?? "connected"}` : "Not connected"}
            </p>
          </div>
          {row ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => remove.mutate(cli)}
              disabled={remove.isPending}
            >
              Disconnect
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => setOpen(cli)}>
              Connect
            </Button>
          )}
        </div>
        {row && row.models.length > 0 && (
          <p className="mt-2 truncate text-[11px] text-muted-foreground">{row.models.join(" · ")}</p>
        )}
        {open === cli && !row && (
          <div className="mt-2 space-y-2">
            <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>
            <Textarea
              value={token}
              onChange={(e) => setToken(e.target.value)}
              rows={3}
              placeholder={cli === "codex" ? "Paste the contents of ~/.codex/auth.json" : "Paste the Antigravity token"}
              className="font-mono text-[11px]"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                className="flex-1"
                disabled={!token.trim() || busy}
                onClick={() => mutation.mutate(cli)}
              >
                {busy ? "Checking…" : "Connect"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        Your CLI subscription
      </p>
      {card(
        "codex",
        "Codex CLI",
        "Run `codex login` on your machine, then open ~/.codex/auth.json and paste the whole file here. Runs use your ChatGPT subscription, not our keys.",
      )}
      {card(
        "antigravity",
        "Antigravity",
        "Paste the token from your Antigravity CLI login. Runs use your Antigravity plan.",
      )}
    </div>
  );
}
