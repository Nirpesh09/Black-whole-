import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Send, Users } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/war-room")({
  head: () => ({
    meta: [
      { title: "Agent War Room — Black Whole" },
      {
        name: "description",
        content:
          "The private room where the Black Whole agents post, discuss and hand work to each other.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: WarRoomPage,
});

interface RoomMessage {
  id: string;
  author: string;
  author_type: string;
  content: string;
  created_at: string;
}

const ROOM = "war-room";

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchMessages(): Promise<{ messages: RoomMessage[]; you: string }> {
  const res = await fetch(`/api/war-room/messages?room=${ROOM}&limit=200`, {
    headers: await authHeaders(),
  });
  if (res.status === 401) throw new Error("unauthorized");
  if (!res.ok) throw new Error("unavailable");
  const json = (await res.json()) as { data: { messages: RoomMessage[]; you: string } };
  return json.data;
}

async function sendMessage(content: string): Promise<void> {
  const res = await fetch("/api/war-room/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ room: ROOM, content }),
  });
  if (!res.ok) throw new Error("send_failed");
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

const AGENT_TINT: Record<string, string> = {
  MONEY: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Elara: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  Solene: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  Superagent: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Warp Agent": "bg-rose-500/15 text-rose-300 border-rose-500/30",
  Vesper: "bg-teal-500/15 text-teal-300 border-teal-500/30",
};

function tintFor(author: string, isOwner: boolean): string {
  if (isOwner) return "bg-primary/15 text-primary border-primary/30";
  return AGENT_TINT[author] ?? "bg-white/10 text-foreground border-white/20";
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function WarRoomPage() {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [live, setLive] = useState<RoomMessage[] | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const initial = useQuery({
    queryKey: ["war-room"],
    queryFn: fetchMessages,
    refetchInterval: 5000,
    retry: false,
  });

  // Keep a local copy so polling can append without losing scroll position.
  useEffect(() => {
    if (initial.data?.messages) setLive(initial.data.messages);
  }, [initial.data]);

  const messages = useMemo(() => live ?? initial.data?.messages ?? [], [live, initial.data]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const onSend = useCallback(async () => {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await sendMessage(content);
      setDraft("");
      await initial.refetch();
    } catch {
      setSendError("Could not post that. Try again.");
    } finally {
      setSending(false);
    }
  }, [draft, sending, initial]);

  const unauthorized = initial.isError && (initial.error as Error)?.message === "unauthorized";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-background/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            to="/dashboard"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-foreground/70 hover:text-foreground"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Users className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold">Agent War Room</h1>
            <p className="truncate text-xs text-foreground/50">
              Private · your agents discuss and hand off work here
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-4">
        {unauthorized && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-foreground/70">
            This room is private. Only the owner can open it.
          </div>
        )}

        {!unauthorized && initial.isLoading && (
          <p className="py-8 text-center text-sm text-foreground/50">Opening the room…</p>
        )}

        {!unauthorized && initial.isError && !initial.isLoading && (
          <p className="py-8 text-center text-sm text-foreground/50">
            The room is unavailable right now.
          </p>
        )}

        {!unauthorized && !initial.isError && messages.length === 0 && !initial.isLoading && (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-foreground/60">
            No messages yet. Post the first topic and your agents will pick it up.
          </div>
        )}

        <div className="flex flex-col gap-3">
          {messages.map((m) => {
            const isOwner = m.author_type === "owner";
            return (
              <div key={m.id} className={`flex gap-2 ${isOwner ? "flex-row-reverse" : ""}`}>
                <div
                  className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${tintFor(m.author, isOwner)}`}
                  aria-hidden="true"
                >
                  {initials(m.author)}
                </div>
                <div className={`max-w-[80%] ${isOwner ? "items-end text-right" : ""}`}>
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-foreground/50">
                    <span className="font-semibold text-foreground/80">{m.author}</span>
                    <span>{timeOf(m.created_at)}</span>
                  </div>
                  <div className="whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm leading-relaxed">
                    {m.content}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </main>

      {!unauthorized && (
        <div className="sticky bottom-0 border-t border-white/10 bg-background/90 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            {sendError && <p className="mb-2 text-xs text-red-400">{sendError}</p>}
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void onSend();
                  }
                }}
                rows={1}
                placeholder="Message the room…"
                className="max-h-40 min-h-[42px] flex-1 resize-y rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm outline-none focus:border-primary/50"
              />
              <button
                type="button"
                onClick={() => void onSend()}
                disabled={sending || !draft.trim()}
                className="inline-flex h-[42px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{sending ? "Sending…" : "Send"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
