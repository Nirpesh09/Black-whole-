import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getAiInstructions,
  saveAiInstructions,
  getBuilderInstructions,
  saveBuilderInstructions,
} from "@/lib/agent-workspace.functions";

type Agent = "normal" | "superagent" | "game";

export function CustomInstructions() {
  const getSuper = useServerFn(getAiInstructions);
  const saveSuper = useServerFn(saveAiInstructions);
  const getBuilders = useServerFn(getBuilderInstructions);
  const saveBuilder = useServerFn(saveBuilderInstructions);
  const [values, setValues] = useState<Record<Agent, string>>({
    normal: "",
    superagent: "",
    game: "",
  });
  const [agent, setAgent] = useState<Agent>("superagent");
  const [available, setAvailable] = useState({ enabled: false, gameAllowed: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getSuper(), getBuilders()])
      .then(([superagent, builders]) => {
        if (!active) return;
        setValues({
          superagent: superagent.instructions,
          normal: builders.normal,
          game: builders.game,
        });
        setAvailable({ enabled: builders.enabled, gameAllowed: builders.gameAllowed });
      })
      .catch(() => {
        if (active) setError("Could not load instructions. Reload settings to try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getSuper, getBuilders]);

  async function save() {
    setSaving(true);
    try {
      if (agent === "superagent") await saveSuper({ data: { instructions: values.superagent } });
      else await saveBuilder({ data: { agent, instructions: values[agent] } });
      toast.success("Instructions saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save instructions");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-xl space-y-3 border-t border-border pt-6">
      <h3 className="font-semibold">Custom instructions</h3>
      <p className="text-sm text-muted-foreground">
        Set preferences for each agent. Changes apply to new requests.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose an agent">
        {(["normal", "superagent", "game"] as const).map((item) => {
          if (item === "game" && !available.gameAllowed) return null;
          const disabled = item !== "superagent" && !available.enabled;
          return (
            <button
              key={item}
              type="button"
              disabled={disabled}
              aria-pressed={agent === item}
              onClick={() => setAgent(item)}
              className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {item === "normal" ? "Normal agent" : item === "game" ? "Game agent" : "Superagent"}
            </button>
          );
        })}
      </div>
      {!available.enabled && !loading && (
        <p className="text-sm text-muted-foreground">
          Builder instructions require server configuration.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <label className="block text-sm" htmlFor="agent-instructions">
        Instructions
      </label>
      <textarea
        id="agent-instructions"
        rows={5}
        maxLength={5000}
        disabled={loading || !!error}
        value={values[agent]}
        onChange={(event) => setValues((old) => ({ ...old, [agent]: event.target.value }))}
        className="w-full rounded-lg border border-input bg-background p-3 text-foreground"
      />
      <ButtonForInstructions disabled={saving || loading || !!error} onClick={save} />
    </section>
  );
}

function ButtonForInstructions({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
    >
      Save instructions
    </button>
  );
}
