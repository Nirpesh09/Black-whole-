import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Brain, Check, Trash2, Pencil, Plus } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/agent/learned")({
  head: () => ({
    meta: [
      { title: "What your agent learned about you — Black Hole" },
      { name: "description", content: "See, approve, edit or delete everything your Black Hole agent remembers about you." },
      { property: "og:title", content: "What your agent learned — Black Hole" },
      { property: "og:description", content: "Control your agent's learned preferences, rules and lessons." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LearnedPage,
});

type Row = {
  id: string;
  kind: string;
  content: string;
  source: string;
  confidence: number;
  approved: boolean;
  created_at: string;
};

function LearnedPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from("agent_user_profile")
      .select("id, kind, content, source, confidence, approved, created_at")
      .order("created_at", { ascending: false });
    if (error) toast.error("Could not load what your agent learned.");
    setRows((data ?? []) as Row[]);
  };
  useEffect(() => {
    void load();
  }, []);

  const add = async () => {
    const text = draft.trim();
    if (text.length < 3) return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from("agent_user_profile").insert({
      user_id: u.user.id, kind: /^(always|never)\b/i.test(text) ? "rule" : "preference",
      content: text.slice(0, 500), source: "user", confidence: 1, approved: true,
    });
    if (error) return toast.error("Could not save.");
    setDraft("");
    void load();
  };
  const remove = async (id: string) => {
    await supabase.from("agent_user_profile").delete().eq("id", id);
    void load();
  };
  const approve = async (id: string) => {
    await supabase.from("agent_user_profile").update({ approved: true, updated_at: new Date().toISOString() }).eq("id", id);
    void load();
  };
  const saveEdit = async () => {
    if (!editing) return;
    await supabase.from("agent_user_profile").update({ content: editing.text.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", editing.id);
    setEditing(null);
    void load();
  };

  const pending = rows?.filter((r) => !r.approved) ?? [];
  const active = rows?.filter((r) => r.approved) ?? [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex items-center gap-3">
        <span className="agent-brain-glow grid h-10 w-10 place-items-center rounded-full bg-muted">
          <Brain className="h-5 w-5 text-foreground" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">What I learned about you</h1>
          <p className="text-sm text-muted-foreground">Your agent uses these in every task. Nothing is hidden — edit or delete anything.</p>
        </div>
      </div>

      <div className="mt-6 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder='Teach it something, e.g. "Always use rounded buttons"'
          className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring"
        />
        <Button onClick={add}><Plus className="mr-1 h-4 w-4" />Teach</Button>
      </div>

      {rows === null ? (
        <div className="mt-10 flex justify-center"><Spinner className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {pending.length > 0 && (
            <Section title={`Waiting for your approval (${pending.length})`}>
              {pending.map((r) => (
                <Item key={r.id} r={r} editing={editing} setEditing={setEditing} saveEdit={saveEdit} remove={remove} approve={approve} />
              ))}
            </Section>
          )}
          <Section title={`In use (${active.length})`}>
            {active.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet. Tell your agent "remember…" or "always…" in chat, or teach it above.</p>}
            {active.map((r) => (
              <Item key={r.id} r={r} editing={editing} setEditing={setEditing} saveEdit={saveEdit} remove={remove} />
            ))}
          </Section>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      <div className="divide-y divide-border rounded-2xl border border-border">{children}</div>
    </section>
  );
}

function Item({
  r, editing, setEditing, saveEdit, remove, approve,
}: {
  r: Row;
  editing: { id: string; text: string } | null;
  setEditing: (v: { id: string; text: string } | null) => void;
  saveEdit: () => void;
  remove: (id: string) => void;
  approve?: (id: string) => void;
}) {
  const isEditing = editing?.id === r.id;
  return (
    <div className="flex items-start gap-3 p-3">
      <span className="mt-0.5 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        {r.kind}{r.source === "agent" ? " · learned" : ""}
      </span>
      <div className="flex-1 text-sm text-foreground">
        {isEditing ? (
          <input
            autoFocus
            value={editing.text}
            onChange={(e) => setEditing({ id: r.id, text: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && saveEdit()}
            onBlur={saveEdit}
            className="w-full rounded-md border border-border bg-background px-2 py-1"
          />
        ) : (
          r.content
        )}
      </div>
      <div className="flex gap-1">
        {approve && <Button size="icon" variant="ghost" aria-label="Approve" onClick={() => approve(r.id)}><Check className="h-4 w-4" /></Button>}
        <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing({ id: r.id, text: r.content })}><Pencil className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
