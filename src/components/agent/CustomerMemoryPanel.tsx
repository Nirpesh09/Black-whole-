import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain, Check, Pencil, Trash2, Pause, Play, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  agentLabels,
  type AgentKind,
  type Entry,
  memoryProblem,
  packMemory,
  unpackMemory,
} from "@/lib/customer-memory";

export function CustomerMemoryPanel() {
  const { user, loading } = useAuth();
  if (!user)
    return <p role="status">{loading ? "Loading memory…" : "Sign in to manage memory."}</p>;
  return <AccountMemory key={user.id} owner={user.id} />;
}
async function listEntries(owner: string) {
  const entries: Entry[] = [];
  for (let start = 0; ; start += 200) {
    const { data, error } = await supabase
      .from("agent_user_profile")
      .select("id,user_id,content,kind,source,confidence,approved,updated_at")
      .eq("user_id", owner)
      .order("id")
      .range(start, start + 199);
    if (error) throw error;
    for (const row of data) {
      const entry = unpackMemory(row);
      if (entry && entry.user_id === owner) entries.push(entry);
    }
    if (data.length < 200) break;
  }
  return entries.sort(
    (a, b) => Number(a.approved) - Number(b.approved) || b.updated_at.localeCompare(a.updated_at),
  );
}

function AccountMemory({ owner }: { owner: string }) {
  const [agent, setAgent] = useState<AgentKind>("normal");
  const [scope, setScope] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<Entry>();
  const [removing, setRemoving] = useState<string>();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const memory = useQuery({
    queryKey: ["customer-memory", owner],
    queryFn: () => listEntries(owner),
    retry: 1,
    gcTime: 0,
  });
  const names = useQuery({
    queryKey: ["memory-scopes", owner, agent],
    queryFn: async () => {
      const { data, error } =
        agent === "super"
          ? await supabase.from("agents").select("id,name").eq("user_id", owner)
          : await supabase
              .from("projects")
              .select("id,name")
              .eq("user_id", owner)
              .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const rows = (memory.data ?? []).filter((r) => r.agent === agent);
  const pauses = rows.filter((r) => r.slot === "pause" && !r.project);
  const paused = pauses.length > 0;
  const nameOf = (id?: string) =>
    id
      ? names.data?.find((p) => p.id === id)?.name ||
        `${agent === "super" ? "Agent" : "Project"} · ${id.slice(0, 8)}`
      : "Across this agent";
  const visible = rows.filter(
    (r) =>
      r.slot !== "pause" &&
      [nameOf(r.project), r.text, r.kind]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  const reset = () => {
    setDraft("");
    setScope("");
    setEditing(undefined);
    setRemoving(undefined);
  };
  async function change(work: () => Promise<void>, message: string) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      reset();
      setNotice(message);
    } catch {
      setNotice("Couldn’t update memory. Refresh and try again.");
    } finally {
      await memory.refetch();
      setBusy(false);
    }
  }
  async function pauseOrResume() {
    if (paused) {
      const { error } = await supabase
        .from("agent_user_profile")
        .delete()
        .eq("user_id", owner)
        .in(
          "id",
          pauses.map((r) => r.id),
        );
      if (error) throw error;
    } else {
      const { error } = await supabase.from("agent_user_profile").insert({
        user_id: owner,
        kind: "preference",
        source: "user",
        confidence: 1,
        approved: false,
        content: packMemory({ agent }, "pause", "Memory paused"),
      });
      if (error) throw error;
    }
  }
  async function revise(row: Entry, action: "delete" | "approve" | "edit") {
    const table = supabase.from("agent_user_profile");
    const mutation =
      action === "delete"
        ? table.delete()
        : table.update({
            approved: true,
            updated_at: new Date().toISOString(),
            ...(action === "edit"
              ? {
                  content: packMemory(row, row.slot, draft),
                  source: "user",
                  confidence: 1,
                  ...(row.slot === "note" || row.slot === "idea"
                    ? { id: crypto.randomUUID() }
                    : {}),
                }
              : {}),
          });
    const { error } = await mutation
      .eq("user_id", owner)
      .eq("id", row.id)
      .eq("updated_at", row.updated_at)
      .select("id")
      .single();
    if (error) throw error;
  }
  async function submit() {
    if (busy || paused) return;
    const problem = memoryProblem(draft);
    if (problem) {
      setNotice(problem);
      return;
    }
    if (
      rows.some(
        (r) =>
          r.id !== editing?.id &&
          r.approved &&
          r.project === (editing ? editing.project : scope || undefined) &&
          r.text.trim().toLowerCase() === draft.trim().toLowerCase(),
      )
    ) {
      setNotice("Already saved in this scope.");
      return;
    }
    await change(async () => {
      if (editing) return revise(editing, "edit");
      const { error } = await supabase.from("agent_user_profile").insert({
        user_id: owner,
        kind: "preference",
        source: "user",
        confidence: 1,
        approved: true,
        content: packMemory({ agent, project: scope || undefined }, "note", draft),
      });
      if (error) throw error;
    }, "Memory saved");
  }
  return (
    <section
      className="mx-auto w-full max-w-3xl space-y-5 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-6"
      aria-label="Agent memory"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Brain className="size-5" aria-hidden />
          Agent memory
        </h2>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !memory.isSuccess}
          onClick={() =>
            void change(
              pauseOrResume,
              paused ? "Memory resumed" : "Memory paused for future requests",
            )
          }
        >
          {paused ? <Play /> : <Pause />}
          {paused ? "Resume memory" : "Pause memory"}
        </Button>
      </div>
      <div role="group" aria-label="Choose agent" className="flex flex-wrap gap-1.5">
        {(Object.keys(agentLabels) as AgentKind[]).map((key) => (
          <Button
            type="button"
            size="sm"
            key={key}
            disabled={busy}
            aria-pressed={agent === key}
            variant={agent === key ? "default" : "outline"}
            onClick={() => {
              reset();
              setNotice("");
              setQuery("");
              setAgent(key);
            }}
          >
            {agentLabels[key]}
          </Button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground" role="status">
        {paused
          ? `${agentLabels[agent]} won’t read or save memories on new requests. You can still remove items.`
          : "Use /remember, /recall or /forget in chat. Clear preferences are saved automatically. Review suggestions before the agent uses them."}{" "}
        Chat history {agent === "super" ? "and saved facts are" : "is"} managed separately.
      </p>
      {notice && (
        <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      {memory.isError ? (
        <div role="alert">
          Couldn’t load memory.{" "}
          <Button variant="outline" onClick={() => void memory.refetch()}>
            Retry
          </Button>
        </div>
      ) : memory.isPending ? (
        <p>Loading memory…</p>
      ) : (
        <>
          {!paused && (
            <form
              id="agent-memory-editor"
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <label className="block text-sm font-medium" htmlFor="bw-note">
                {editing ? "Edit memory" : "Add a memory"}
              </label>
              <textarea
                id="bw-note"
                className="w-full resize-y rounded-xl border border-border bg-background p-3 text-sm"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={busy}
                maxLength={400}
                rows={3}
                placeholder="I prefer short updates and accessible designs."
              />
              <div className="flex flex-wrap items-center gap-2">
                {editing ? (
                  <span className="mr-auto text-xs">{nameOf(editing.project)}</span>
                ) : (
                  <select
                    aria-label="Memory scope"
                    className="mr-auto min-w-0 max-w-full rounded-lg border border-border bg-background p-2 text-sm"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    disabled={busy}
                  >
                    <option value="">
                      {agent === "super" ? "All my Superagents" : "All projects for this agent"}
                    </option>
                    {names.data?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                {editing && (
                  <Button type="button" size="sm" variant="outline" onClick={reset}>
                    Cancel
                  </Button>
                )}
                <Button size="sm" type="submit" disabled={busy || draft.trim().length < 3}>
                  {editing ? "Save changes" : "Save memory"}
                </Button>
              </div>
              {names.isError && (
                <p role="alert" className="text-xs">
                  Couldn’t load available scopes.{" "}
                  <button type="button" onClick={() => void names.refetch()}>
                    Retry
                  </button>
                </p>
              )}
            </form>
          )}
          <div className="flex items-center gap-2 border-b border-border pb-2 text-sm">
            <Search className="size-4 text-muted-foreground" aria-hidden />
            <input
              aria-label="Search memories"
              className="min-w-0 grow bg-transparent py-1"
              type="search"
              placeholder="Search memories"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="text-xs tabular-nums text-muted-foreground">
              {visible.length} {visible.length === 1 ? "item" : "items"}
            </span>
          </div>
          {!visible.length && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {query ? "No matching memories." : "No saved memories for this agent yet."}
            </p>
          )}
          <ul className="divide-y divide-border">
            {visible.map((r) => {
              const learned = r.slot.startsWith("outcome-") || r.slot === "brief";
              return (
                <li className="space-y-2 py-3" key={r.id}>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {!r.approved
                        ? "Needs approval"
                        : learned
                          ? "Project checks"
                          : r.slot.startsWith("style-")
                            ? "Working style"
                            : r.kind === "lesson"
                              ? "Lesson"
                              : "Saved note"}
                    </span>
                    <span className="max-w-full truncate">{nameOf(r.project)}</span>
                    <time dateTime={r.updated_at}>
                      {new Date(r.updated_at).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{r.text}</p>
                  <div className="flex flex-wrap items-center gap-1">
                    {removing === r.id ? (
                      <>
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={busy}
                          onClick={() => void change(() => revise(r, "delete"), "Memory removed")}
                        >
                          Confirm removal
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setRemoving(undefined)}>
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        {!r.approved && !paused && (
                          <Button
                            size="sm"
                            disabled={busy || !!memoryProblem(r.text)}
                            onClick={() =>
                              void change(() => revise(r, "approve"), "Memory approved")
                            }
                          >
                            <Check />
                            Approve
                          </Button>
                        )}
                        {!learned && !paused && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setEditing(r);
                              setDraft(r.text);
                              setRemoving(undefined);
                              document.getElementById("bw-note")?.focus();
                            }}
                          >
                            <Pencil />
                            Edit
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => setRemoving(r.id)}
                        >
                          <Trash2 />
                          Remove
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
