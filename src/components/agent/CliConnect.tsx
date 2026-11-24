import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  listCliConnections,
  connectCli,
  disconnectCli,
  createCliPairCode,
} from "@/lib/cli-connections.functions";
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

  type Cli = "codex" | "antigravity" | "cortex";
  const [open, setOpen] = useState<Cli | null>(null);
  const [token, setToken] = useState("");
  const [pairCode, setPairCode] = useState<string | null>(null);
  const [pairExpiresAt, setPairExpiresAt] = useState(0);
  // Drives the countdown text; also forces a re-render when the code lapses.
  const [tick, setTick] = useState(() => Date.now());
  const [showManual, setShowManual] = useState(false);
  const mint = useServerFn(createCliPairCode);

  const { data: connections = [] } = useQuery({
    queryKey: ["cliConnections"],
    queryFn: () => list(),
    enabled: owner,
    retry: false,
  });

  // One click: mint a 15-minute pairing code and let the local script read the
  // CLI's own credential file. No token is copied by hand.
  const pair = useMutation({
    mutationFn: (cli: Cli) => mint(),
    onSuccess: (r: { code: string; expiresAt?: string }) => {
      setPairCode(r.code);
      setPairExpiresAt(r.expiresAt ? Date.parse(r.expiresAt) : Date.now() + 15 * 60_000);
      setTick(Date.now());
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not start pairing"),
  });

  // While the code is on screen, watch for the machine to finish connecting.
  useEffect(() => {
    if (!pairCode || !open) return;
    const t = window.setInterval(() => {
      setTick(Date.now());
      void qc.invalidateQueries({ queryKey: ["cliConnections"] });
    }, 3000);
    return () => window.clearInterval(t);
  }, [pairCode, open, qc]);

  const mutation = useMutation({
    mutationFn: (cli: Cli) => connect({ data: { cli, token: token.trim() } }),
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
    mutationFn: (cli: Cli) => disconnect({ data: { cli } }),
    onSuccess: () => {
      toast.success("Disconnected");
      qc.invalidateQueries({ queryKey: ["cliConnections"] });
      onChanged?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not disconnect"),
  });

  if (!owner) return null;

  const codeExpired = !!pairExpiresAt && tick > pairExpiresAt;

  const card = (cli: Cli, title: string, hint: string) => {
    const row = connections.find((c) => c.cli === cli);
    const busy = mutation.isPending && mutation.variables === cli;
    // The exact one-liner the panel shows; the code is the only secret in it
    // and it dies after 15 minutes.
    const pairCommand = pairCode
      ? `curl -fsSL https://blackwhole.online/cli/connect.sh | sh -s -- ${pairCode} ${cli}`
      : "";
    return (
      <div key={cli} className="rounded-xl border border-border/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-foreground">{title}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {row
                ? `${row.models.length} models · ${row.account ?? "connected"}`
                : "Not connected"}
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
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setOpen(cli);
                setShowManual(false);
              }}
            >
              Connect
            </Button>
          )}
        </div>
        {row && row.models.length > 0 && (
          <p className="mt-2 truncate text-[11px] text-muted-foreground">
            {row.models.join(" · ")}
          </p>
        )}
        {open === cli && !row && (
          <div className="mt-2 space-y-2">
            <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>

            {pairCode && !codeExpired ? (
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-foreground">
                  Run this once in your terminal:
                </p>
                <code className="block select-all break-all rounded-md bg-muted p-2 font-mono text-[10px] leading-4">
                  {pairCommand}
                </code>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(pairCommand)
                        .then(() => toast.success("Command copied"))
                        .catch(() => toast.error("Copy failed — select the command instead"));
                    }}
                  >
                    Copy command
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPairCode(null)}>
                    New code
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground" role="status">
                  Waiting for your machine… the code expires in{" "}
                  {Math.max(0, Math.ceil((pairExpiresAt - tick) / 60000))} min.
                </p>
              </div>
            ) : pairCode && codeExpired ? (
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground">
                  That pairing code expired after 15 minutes.
                </p>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={pair.isPending}
                    onClick={() => pair.mutate(cli)}
                  >
                    {pair.isPending ? "Preparing…" : "Generate a new code"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setPairCode(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Button
                  size="sm"
                  className="w-full"
                  disabled={pair.isPending}
                  onClick={() => pair.mutate(cli)}
                >
                  {pair.isPending ? "Preparing…" : "Connect automatically"}
                </Button>
                <button
                  type="button"
                  className="text-[10px] text-muted-foreground underline underline-offset-2"
                  onClick={() => setShowManual((v) => !v)}
                >
                  {showManual ? "Hide manual paste" : "Or paste a token manually"}
                </button>
                {showManual && (
                  <div className="space-y-2">
                    <Textarea
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      rows={3}
                      placeholder={
                        cli === "codex"
                          ? "Paste the contents of ~/.codex/auth.json"
                          : `Paste the ${title} token`
                      }
                      className="font-mono text-[11px]"
                    />
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={!token.trim() || busy}
                      onClick={() => mutation.mutate(cli)}
                    >
                      {busy ? "Checking…" : "Connect with token"}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setOpen(null);
                  setPairCode(null);
                }}
              >
                Close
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
        "Connect in one click: we read the session your Antigravity CLI already stored. Runs use your Antigravity plan.",
      )}
      {card(
        "cortex",
        "Cortex",
        "Connect in one click: we read your Snowflake Cortex CLI session. Runs use your Cortex access.",
      )}
    </div>
  );
}
