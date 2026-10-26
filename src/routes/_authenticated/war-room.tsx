import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, Link2, Send, ShieldCheck, UserPlus, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/war-room")({
  ssr: false,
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

type Role = "owner" | "admin" | "member";

interface RoomMessage {
  id: string;
  author: string;
  author_type: string;
  content: string;
  created_at: string;
}

interface RoomMember {
  name: string;
  role: Role;
  kind: "person" | "agent";
}

interface RoomState {
  name: string;
  photo: string;
  members: RoomMember[];
  you: { name: string; role: Role; kind: string };
}

const ROOM = "war-room";
const TOKEN_KEY = "bw_war_room_invite";
const POLL_MS = 2000;

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: await authHeaders() });
  if (res.status === 401) throw new Error("unauthorized");
  if (!res.ok) throw new Error("unavailable");
  const json = (await res.json()) as { data: T };
  return json.data;
}

const fetchState = () => getJson<RoomState>(`/api/war-room/state`);
const fetchMessages = () =>
  getJson<{ messages: RoomMessage[]; you: string; role: Role }>(
    `/api/war-room/messages?room=${ROOM}&limit=200`,
  );

async function postMessage(content: string): Promise<void> {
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

const TINTS: Record<string, string> = {
  MONEY: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Elara: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  Solene: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  Superagent: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Warp Agent": "bg-rose-500/15 text-rose-300 border-rose-500/30",
  Vesper: "bg-teal-500/15 text-teal-300 border-teal-500/30",
};

function tintFor(author: string, isOwner: boolean, isMember: boolean): string {
  if (isOwner) return "bg-primary/20 text-primary border-primary/40";
  if (isMember) return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
  return TINTS[author] ?? "bg-white/10 text-foreground border-white/20";
}

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function dayOf(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString();
}

function RoleBadge({ role }: { role: Role }) {
  if (role === "owner") {
    return (
      <span className="rounded-full border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
        Owner
      </span>
    );
  }
  if (role === "admin") {
    return (
      <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">
        Admin
      </span>
    );
  }
  return (
    <span className="rounded-full border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-foreground/60">
      Member
    </span>
  );
}

function WarRoomPage() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [live, setLive] = useState<RoomMessage[] | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const state = useQuery({ queryKey: ["war-room-state"], queryFn: fetchState, retry: false });
  const initial = useQuery({
    queryKey: ["war-room"],
    queryFn: fetchMessages,
    refetchInterval: POLL_MS,
    retry: false,
  });

  // Complete a join that started on the invite link before sign-in.
  useEffect(() => {
    let token: string | null = null;
    try {
      token = window.sessionStorage.getItem(TOKEN_KEY);
    } catch {
      token = null;
    }
    if (!token) return;
    (async () => {
      try {
        const res = await fetch("/api/war-room/join", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ token }),
        });
        if (res.ok) {
          try {
            window.sessionStorage.removeItem(TOKEN_KEY);
          } catch {
            // ignore
          }
          await Promise.all([state.refetch(), initial.refetch()]);
        }
      } catch {
        // leave the token in place for a later attempt
      }
    })();
  }, [state, initial]);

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
    // Optimistic: show it instantly, the poll confirms it.
    const optimistic: RoomMessage = {
      id: `local-${Date.now()}`,
      author: state.data?.you.name ?? "You",
      author_type: state.data?.you.role === "owner" ? "owner" : "member",
      content,
      created_at: new Date().toISOString(),
    };
    setLive([...(live ?? initial.data?.messages ?? []), optimistic]);
    setDraft("");
    try {
      await postMessage(content);
      await initial.refetch();
    } catch {
      setSendError("Could not post that. Try again.");
      setLive((prev) => (prev ?? []).filter((m) => m.id !== optimistic.id));
    } finally {
      setSending(false);
    }
  }, [draft, sending, live, initial, state.data]);

  const onInvite = useCallback(async () => {
    setInviteBusy(true);
    setCopied(false);
    try {
      const res = await fetch("/api/war-room/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ role: "member", ttlDays: 30 }),
      });
      if (!res.ok) throw new Error("failed");
      const json = (await res.json()) as { data: { invite: { link: string } } };
      setInviteLink(json.data.invite.link);
    } catch {
      setSendError("Could not create an invite link.");
    } finally {
      setInviteBusy(false);
    }
  }, []);

  const copyLink = useCallback(async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [inviteLink]);

  const unauthorized = initial.isError && (initial.error as Error)?.message === "unauthorized";
  const you = state.data?.you;
  const canInvite = you?.role === "owner" || you?.role === "admin";
  const memberCount = state.data?.members.length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            to="/dashboard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-foreground/70 hover:text-foreground"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setShowMembers((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            aria-label="Show members"
          >
            <img
              src={state.data?.photo ?? "/images/war-room.jpg"}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full border border-white/15 object-cover"
            />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">
                {state.data?.name ?? "Agent War Room"}
              </span>
              <span className="block truncate text-xs text-foreground/50">
                {memberCount > 0 ? `${memberCount} members` : "Private room"} · live
                {you ? ` · you are ${you.role}` : ""}
              </span>
            </span>
          </button>
          {canInvite && (
            <button
              type="button"
              onClick={() => void onInvite()}
              disabled={inviteBusy}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {inviteBusy ? "…" : "Invite"}
            </button>
          )}
        </div>

        {inviteLink && (
          <div className="mx-auto w-full max-w-3xl px-4 pb-3">
            <div className="rounded-xl border border-primary/30 bg-primary/10 p-3">
              <p className="mb-2 text-xs font-medium text-primary">
                Invite link — anyone who opens it joins after signing in to Black Whole
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteLink}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-background/60 px-2.5 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {showMembers && (
        <div className="border-b border-white/10 bg-white/[0.03]">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground/50">
              <Users className="h-3.5 w-3.5" /> Members
            </div>
            <ul className="space-y-1.5">
              {(state.data?.members ?? []).map((m) => (
                <li key={`${m.kind}-${m.name}`} className="flex items-center gap-2.5 text-sm">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-semibold ${tintFor(m.name, m.role === "owner", m.kind === "person")}`}
                  >
                    {initials(m.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{m.name}</span>
                  {m.kind === "agent" && (
                    <span className="rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] text-foreground/50">
                      agent
                    </span>
                  )}
                  <RoleBadge role={m.role} />
                </li>
              ))}
              {memberCount === 0 && (
                <li className="text-sm text-foreground/50">No members yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-4">
        {unauthorized && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-foreground/70">
            This room is private. You need an invite link from the owner to get in.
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
            No messages yet. Post the first topic and the agents will pick it up.
          </div>
        )}

        <div className="flex flex-col gap-3">
          {messages.map((m, i) => {
            const isOwner = m.author_type === "owner";
            const isMember = m.author_type === "member";
            const prev = messages[i - 1];
            const newDay = !prev || dayOf(prev.created_at) !== dayOf(m.created_at);
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-3 text-center text-[11px] uppercase tracking-wide text-foreground/40">
                    {dayOf(m.created_at)}
                  </div>
                )}
                <div className={`flex gap-2 ${isOwner ? "flex-row-reverse" : ""}`}>
                  <div
                    className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${tintFor(m.author, isOwner, isMember)}`}
                    aria-hidden="true"
                  >
                    {initials(m.author)}
                  </div>
                  <div className={`max-w-[80%] ${isOwner ? "items-end text-right" : ""}`}>
                    <div
                      className={`mb-1 flex items-center gap-2 text-[11px] text-foreground/50 ${isOwner ? "justify-end" : ""}`}
                    >
                      <span className="font-semibold text-foreground/80">{m.author}</span>
                      <span>{timeOf(m.created_at)}</span>
                    </div>
                    <div className="whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm leading-relaxed">
                      {m.content}
                    </div>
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
            {you && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-foreground/40">
                <ShieldCheck className="h-3 w-3" /> Posting as {you.name}
                <RoleBadge role={you.role} />
              </p>
            )}
          </div>
        </div>
      )}

      {!you && !unauthorized && !initial.isLoading && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-background/90 px-3 py-1.5 text-xs text-foreground/60">
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="h-3 w-3" /> Read-only until you join with an invite link
          </span>
        </div>
      )}

      <button type="button" className="sr-only" onClick={() => void navigate({ to: "/war-room" })}>
        stay
      </button>
    </div>
  );
}
