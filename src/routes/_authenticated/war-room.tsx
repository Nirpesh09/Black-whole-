import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  AtSign,
  Bell,
  BellRing,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Plus,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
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
  attachment_url: string | null;
  attachment_type: string | null;
  attachment_name: string | null;
  created_at: string;
}

interface RoomMember {
  name: string;
  role: Role;
  kind: "person" | "agent";
  online: boolean;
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
const BUCKET = "war-room";
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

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

async function postMessage(input: {
  content: string;
  attachment?: { url: string; type: string; name: string } | null;
}): Promise<void> {
  const res = await fetch("/api/war-room/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ room: ROOM, ...input }),
  });
  if (!res.ok) throw new Error("send_failed");
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

const TINTS: Record<string, string> = {
  MONEY: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  Elara: "bg-violet-500/15 text-violet-300 border-violet-500/40",
  Solene: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  Superagent: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  "Warp Agent": "bg-rose-500/15 text-rose-300 border-rose-500/40",
  Vesper: "bg-teal-500/15 text-teal-300 border-teal-500/40",
};

function tintFor(author: string, isOwner: boolean, isPerson: boolean): string {
  if (isOwner) return "bg-amber-400/20 text-amber-200 border-amber-400/40";
  if (isPerson) return "bg-indigo-500/15 text-indigo-300 border-indigo-500/40";
  return TINTS[author] ?? "bg-white/10 text-neutral-200 border-white/20";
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

function isImage(type: string | null): boolean {
  return !!type && type.startsWith("image/");
}
function isVideo(type: string | null): boolean {
  return !!type && type.startsWith("video/");
}

function RoleBadge({ role }: { role: Role }) {
  const map: Record<Role, string> = {
    owner: "border-amber-400/40 bg-amber-400/15 text-amber-200",
    admin: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    member: "border-white/15 bg-white/5 text-neutral-400",
  };
  return (
    <span
      className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${map[role]}`}
    >
      {role}
    </span>
  );
}

/** Unique username for every member, derived from their name.
 *  "Warp Agent" -> warp_agent, "Nirpesh LEGEND" -> nirpesh_legend.
 *  Collisions get a number (amit, amit2) in roster order, so every
 *  username is unique with no database change — a new joiner gets one
 *  automatically the moment they appear in the roster. */
function usernameBase(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base || "member";
}

function assignUsernames(members: RoomMember[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  for (const m of members) {
    const base = usernameBase(m.name);
    let handle = base;
    let n = 2;
    while (used.has(handle)) handle = `${base}${n++}`;
    used.add(handle);
    out.set(`${m.kind}:${m.name}`, handle);
  }
  return out;
}

/** Highlight @mentions inside a message. Tags are the members' unique
 *  usernames plus @everyone; old @display-name mentions still highlight
 *  so earlier messages keep working. A username tag addresses that one
 *  person only — @everyone is the only tag that addresses the whole room. */
function renderContent(content: string, tags: { text: string; everyone: boolean }[]) {
  if (!tags.length) return content;
  const escaped = tags
    .slice()
    .sort((a, b) => b.text.length - a.text.length)
    .map((t) => t.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`@(${escaped.join("|")})(?![A-Za-z0-9_])`, "g");
  const out: (string | ReactNode)[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    if (m.index > last) out.push(content.slice(last, m.index));
    const matched = m[1];
    const tag = tags.find((t) => t.text === matched);
    out.push(
      <span
        key={`${m.index}-${matched}`}
        className={
          tag?.everyone
            ? "rounded bg-amber-500/25 px-1 font-semibold text-amber-200"
            : "rounded bg-sky-500/20 px-1 font-medium text-sky-300"
        }
      >
        @{matched}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < content.length) out.push(content.slice(last));
  return out;
}

function WarRoomPage() {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [live, setLive] = useState<RoomMessage[] | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<{ file: File; preview: string | null } | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [notifyState, setNotifyState] = useState<NotificationPermission>("default");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSeenIdRef = useRef<string | null>(null);
  const bootstrappedRef = useRef(false);

  const state = useQuery({ queryKey: ["war-room-state"], queryFn: fetchState, retry: false });
  const initial = useQuery({
    queryKey: ["war-room"],
    queryFn: fetchMessages,
    refetchInterval: POLL_MS,
    retry: false,
  });

  const messages = useMemo(() => live ?? initial.data?.messages ?? [], [live, initial.data]);
  const members = useMemo(() => state.data?.members ?? [], [state.data?.members]);
  const usernames = useMemo(() => assignUsernames(members), [members]);
  const you = state.data?.you;
  const youUsername = useMemo(() => {
    if (!you) return null;
    const found = members.find((m) => m.name === you.name);
    return found
      ? (usernames.get(`${found.kind}:${found.name}`) ?? usernameBase(found.name))
      : usernameBase(you.name);
  }, [you, members, usernames]);
  const mentionTags = useMemo(() => {
    const tags: { text: string; everyone: boolean }[] = [{ text: "everyone", everyone: true }];
    for (const m of members) {
      const u = usernames.get(`${m.kind}:${m.name}`);
      if (u) tags.push({ text: u, everyone: false });
      if (m.name !== u) tags.push({ text: m.name, everyone: false });
    }
    return tags;
  }, [members, usernames]);
  const canInvite = you?.role === "owner" || you?.role === "admin";
  const onlineCount = (state.data?.members ?? []).filter((m) => m.online).length;

  // Complete a join that started from an invite link before sign-in.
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
        // leave the token for a later attempt
      }
    })();
  }, [state, initial]);

  useEffect(() => {
    if (initial.data?.messages) setLive(initial.data.messages);
  }, [initial.data]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (typeof Notification !== "undefined") setNotifyState(Notification.permission);
  }, []);

  // Notify on genuinely new messages from anyone else.
  useEffect(() => {
    if (!messages.length) return;
    const latest = messages[messages.length - 1];
    if (!bootstrappedRef.current) {
      bootstrappedRef.current = true;
      lastSeenIdRef.current = latest.id;
      return;
    }
    if (latest.id === lastSeenIdRef.current) return;
    lastSeenIdRef.current = latest.id;
    if (latest.author === you?.name) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      const n = new Notification(`${latest.author} · Agent War Room`, {
        body: (latest.content || latest.attachment_name || "Sent an attachment").slice(0, 120),
        icon: state.data?.photo,
        tag: "bw-war-room",
      });
      n.onclick = () => window.focus();
    } catch {
      // notifications can throw on some browsers — never break the room
    }
  }, [messages, you?.name, state.data?.photo]);

  const onEnableNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setNotifyState(perm);
    } catch {
      // ignore
    }
  }, []);

  const onSend = useCallback(async () => {
    const content = draft.trim();
    if ((!content && !pending) || sending) return;
    setSending(true);
    setSendError(null);
    let attachment: { url: string; type: string; name: string } | null = null;
    try {
      if (pending) {
        setUploading(true);
        const ext = pending.file.name.split(".").pop() ?? "bin";
        const path = `${ROOM}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, pending.file, {
          cacheControl: "31536000",
          upsert: false,
          contentType: pending.file.type || "application/octet-stream",
        });
        if (error) throw new Error("upload_failed");
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
        attachment = {
          url: data.publicUrl,
          type: pending.file.type || "file",
          name: pending.file.name,
        };
      }

      const optimistic: RoomMessage = {
        id: `local-${Date.now()}`,
        author: you?.name ?? "You",
        author_type: you?.role === "owner" ? "owner" : you?.kind === "agent" ? "agent" : "member",
        content,
        attachment_url: attachment?.url ?? null,
        attachment_type: attachment?.type ?? null,
        attachment_name: attachment?.name ?? null,
        created_at: new Date().toISOString(),
      };
      setLive([...(live ?? []), optimistic]);
      setDraft("");
      setPending(null);

      await postMessage({ content, attachment });
      await initial.refetch();
    } catch {
      setSendError("Could not send that. Try again.");
      setLive((prev) => (prev ?? []).filter((m) => !m.id.startsWith("local-")));
    } finally {
      setUploading(false);
      setSending(false);
    }
  }, [draft, pending, sending, live, initial, you]);

  const onPickFile = useCallback((file: File | null) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setSendError("That file is over 25 MB.");
      return;
    }
    setSendError(null);
    setPending({ file, preview: isImage(file.type) ? URL.createObjectURL(file) : null });
  }, []);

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

  // Mention picker: watch the word being typed after "@".
  const onDraftChange = useCallback((value: string) => {
    setDraft(value);
    const caret = composerRef.current?.selectionStart ?? value.length;
    const before = value.slice(0, caret);
    const m = /@([\w ]{0,20})$/.exec(before);
    setMentionQuery(m ? m[1] : null);
  }, []);

  const insertMention = useCallback(
    (name: string) => {
      const el = composerRef.current;
      const caret = el?.selectionStart ?? draft.length;
      const before = draft.slice(0, caret);
      const after = draft.slice(caret);
      const replaced = before.replace(/@([\w ]{0,20})$/, `@${name} `);
      const next = replaced + after;
      setDraft(next);
      setMentionQuery(null);
      requestAnimationFrame(() => {
        el?.focus();
        const pos = replaced.length;
        el?.setSelectionRange(pos, pos);
      });
    },
    [draft],
  );

  // The @ button: drop a "@" at the caret and open the full username popup.
  const insertAtSign = useCallback(() => {
    const el = composerRef.current;
    const caret = el?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret);
    const after = draft.slice(caret);
    setDraft(`${before}@${after}`);
    setMentionQuery("");
    requestAnimationFrame(() => {
      el?.focus();
      const pos = before.length + 1;
      el?.setSelectionRange(pos, pos);
    });
  }, [draft]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    const rows: {
      key: string;
      name: string;
      username: string;
      role: Role;
      kind: "person" | "agent";
      everyone: boolean;
    }[] = [];
    if (q === "" || "everyone".includes(q)) {
      rows.push({
        key: "everyone",
        name: "Everyone",
        username: "everyone",
        role: "member",
        kind: "person",
        everyone: true,
      });
    }
    for (const m of members) {
      const u = usernames.get(`${m.kind}:${m.name}`) ?? usernameBase(m.name);
      if (q === "" || u.includes(q) || m.name.toLowerCase().includes(q)) {
        rows.push({
          key: `${m.kind}:${m.name}`,
          name: m.name,
          username: u,
          role: m.role,
          kind: m.kind,
          everyone: false,
        });
      }
    }
    return rows;
  }, [mentionQuery, members, usernames]);

  const unauthorized = initial.isError && (initial.error as Error)?.message === "unauthorized";

  return (
    <div className="flex min-h-screen flex-col bg-[#070708] text-neutral-100">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0b0b0d]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link
            to="/dashboard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-neutral-300 hover:text-white"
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
            <span className="relative shrink-0">
              <img
                src={state.data?.photo ?? "/images/war-room.jpg"}
                alt=""
                className="h-10 w-10 rounded-full border border-white/15 object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0b0b0d] bg-emerald-400" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">
                {state.data?.name ?? "Agent War Room"}
              </span>
              <span className="block truncate text-xs text-neutral-400">
                {onlineCount} online · live
                {you ? ` · you are ${you.role}` : ""}
              </span>
            </span>
          </button>
          {typeof Notification !== "undefined" && notifyState !== "granted" && (
            <button
              type="button"
              onClick={() => void onEnableNotifications()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 text-neutral-300"
              aria-label="Enable notifications"
              title="Enable notifications"
            >
              <Bell className="h-4 w-4" />
            </button>
          )}
          {canInvite && (
            <button
              type="button"
              onClick={() => void onInvite()}
              disabled={inviteBusy}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-emerald-500 px-3 text-xs font-semibold text-black disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {inviteBusy ? "…" : "Invite"}
            </button>
          )}
        </div>

        {notifyState === "granted" && (
          <p className="mx-auto flex w-full max-w-3xl items-center gap-1.5 px-4 pb-2 text-[11px] text-emerald-400">
            <BellRing className="h-3 w-3" /> Notifications on for this room
          </p>
        )}

        {inviteLink && (
          <div className="mx-auto w-full max-w-3xl px-4 pb-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
              <p className="mb-2 text-xs font-medium text-emerald-300">
                Invite link — opens the room and joins them after sign-in
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteLink}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-2 text-xs text-neutral-200"
                />
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-neutral-200"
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
        <div className="border-b border-white/10 bg-white/[0.02]">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              <Users className="h-3.5 w-3.5" /> Members · {onlineCount} online
            </div>
            <ul className="space-y-1.5">
              {(state.data?.members ?? []).map((m) => (
                <li key={`${m.kind}-${m.name}`} className="flex items-center gap-2.5 text-sm">
                  <span className="relative">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-semibold ${tintFor(m.name, m.role === "owner", m.kind === "person")}`}
                    >
                      {initials(m.name)}
                    </span>
                    {m.online && (
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b0b0d] bg-emerald-400" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-neutral-200">
                    {m.name}{" "}
                    <span className="text-neutral-500">
                      @{usernames.get(`${m.kind}:${m.name}`) ?? usernameBase(m.name)}
                    </span>
                    {you?.name === m.name && (
                      <span className="ml-1 rounded-full border border-emerald-500/40 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        you
                      </span>
                    )}
                  </span>
                  {m.kind === "agent" && (
                    <span className="rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] text-neutral-400">
                      agent
                    </span>
                  )}
                  <RoleBadge role={m.role} />
                </li>
              ))}
              {(state.data?.members.length ?? 0) === 0 && (
                <li className="text-sm text-neutral-500">No members yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-4">
        {unauthorized && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-neutral-300">
            This room is private. You need an invite link from the owner to get in.
          </div>
        )}

        {!unauthorized && initial.isLoading && (
          <p className="py-8 text-center text-sm text-neutral-500">Opening the room…</p>
        )}

        {!unauthorized && initial.isError && !initial.isLoading && (
          <p className="py-8 text-center text-sm text-neutral-500">
            The room is unavailable right now.
          </p>
        )}

        {!unauthorized && !initial.isError && messages.length === 0 && !initial.isLoading && (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-neutral-400">
            No messages yet. Post the first topic and the agents will pick it up.
          </div>
        )}

        <div className="flex flex-col gap-3">
          {messages.map((m, i) => {
            const isOwner = m.author_type === "owner";
            const isPerson = m.author_type === "member";
            const prev = messages[i - 1];
            const newDay = !prev || dayOf(prev.created_at) !== dayOf(m.created_at);
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-3 text-center text-[11px] uppercase tracking-wide text-neutral-500">
                    {dayOf(m.created_at)}
                  </div>
                )}
                <div className={`flex gap-2 ${isOwner ? "flex-row-reverse" : ""}`}>
                  <div
                    className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold ${tintFor(m.author, isOwner, isPerson)}`}
                    aria-hidden="true"
                  >
                    {initials(m.author)}
                  </div>
                  <div className={`max-w-[80%] ${isOwner ? "items-end text-right" : ""}`}>
                    <div
                      className={`mb-1 flex items-center gap-2 text-[11px] text-neutral-500 ${isOwner ? "justify-end" : ""}`}
                    >
                      <span className="font-semibold text-neutral-300">{m.author}</span>
                      <span>{timeOf(m.created_at)}</span>
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141416] text-left">
                      {m.attachment_url && isImage(m.attachment_type) && (
                        <a href={m.attachment_url} target="_blank" rel="noreferrer">
                          <img
                            src={m.attachment_url}
                            alt={m.attachment_name ?? "photo"}
                            className="max-h-80 w-full object-cover"
                          />
                        </a>
                      )}
                      {m.attachment_url && isVideo(m.attachment_type) && (
                        <video src={m.attachment_url} controls className="max-h-80 w-full" />
                      )}
                      {m.attachment_url &&
                        !isImage(m.attachment_type) &&
                        !isVideo(m.attachment_type) && (
                          <a
                            href={m.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5 text-sm text-sky-300"
                          >
                            <Download className="h-4 w-4" />
                            {m.attachment_name ?? "Attachment"}
                          </a>
                        )}
                      {m.content && (
                        <div className="whitespace-pre-wrap break-words px-3.5 py-2.5 text-sm leading-relaxed text-neutral-100">
                          {renderContent(m.content, mentionTags)}
                        </div>
                      )}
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
        <div className="sticky bottom-0 border-t border-white/10 bg-[#0b0b0d]/95 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            {sendError && <p className="mb-2 text-xs text-red-400">{sendError}</p>}

            {mentionMatches.length > 0 && (
              <div className="mb-2 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#141416]">
                {mentionMatches.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => insertMention(m.everyone ? "everyone" : m.name)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5"
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold ${
                        m.everyone
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                          : tintFor(m.name, m.role === "owner", m.kind === "person")
                      }`}
                    >
                      {m.everyone ? <Users className="h-3 w-3" /> : initials(m.name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-neutral-200">
                      {m.name}{" "}
                      <span className="text-neutral-500">@{m.username}</span>
                      {m.everyone && (
                        <span className="ml-1 text-[11px] text-amber-300/80">
                          · tags the whole room
                        </span>
                      )}
                    </span>
                    {!m.everyone && <RoleBadge role={m.role} />}
                  </button>
                ))}
              </div>
            )}

            {pending && (
              <div className="mb-2 flex items-center gap-3 rounded-xl border border-white/15 bg-[#141416] p-2">
                {pending.preview ? (
                  <img src={pending.preview} alt="" className="h-12 w-12 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/5 text-neutral-400">
                    <ImageIcon className="h-5 w-5" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-neutral-200">
                    {pending.file.name}
                  </span>
                  <span className="block text-[11px] text-neutral-500">
                    {(pending.file.size / 1024).toFixed(0)} KB · ready to send
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPending(null)}
                  className="rounded-lg p-1.5 text-neutral-400 hover:text-white"
                  aria-label="Remove attachment"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip"
                className="hidden"
                onChange={(e) => {
                  onPickFile(e.target.files?.[0] ?? null);
                  e.currentTarget.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/15 text-neutral-300 hover:text-white disabled:opacity-50"
                aria-label="Add photo or file"
                title="Add photo or file"
              >
                <Plus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => insertAtSign()}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/15 text-neutral-300 hover:text-white"
                aria-label="Mention someone"
                title="Mention someone"
              >
                <AtSign className="h-4 w-4" />
              </button>
              <textarea
                ref={composerRef}
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void onSend();
                  }
                }}
                rows={1}
                placeholder="Message the room…  @ to tag someone, @everyone for all"
                className="max-h-40 min-h-[42px] flex-1 resize-y rounded-xl border border-white/15 bg-[#141416] px-3 py-2.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-emerald-500/50"
              />
              <button
                type="button"
                onClick={() => void onSend()}
                disabled={sending || (!draft.trim() && !pending)}
                className="inline-flex h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-black disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {uploading ? "Uploading…" : sending ? "Sending…" : "Send"}
                </span>
              </button>
            </div>
            {you && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-neutral-500">
                <ShieldCheck className="h-3 w-3" /> Posting as {you.name}
                {youUsername && <span className="text-neutral-500">@{youUsername}</span>}
                <RoleBadge role={you.role} />
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
