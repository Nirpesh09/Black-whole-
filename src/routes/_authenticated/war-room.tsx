import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  AtSign,
  Bell,
  BellRing,
  Camera,
  Check,
  Copy,
  Crown,
  Download,
  Image as ImageIcon,
  Mic,
  Plus,
  Send,
  ShieldCheck,
  Square,
  UserPlus,
  UserX,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { safeHttpUrl } from "@/lib/html-sanitize";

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
  email?: string;
  avatar_url?: string | null;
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
function isAudio(type: string | null): boolean {
  return !!type && type.startsWith("audio/");
}

/** Member photo when set, otherwise coloured initials. */
function Avatar({
  name,
  url,
  size,
  isOwner,
  isPerson,
}: {
  name: string;
  url?: string | null;
  size: string;
  isOwner: boolean;
  isPerson: boolean;
}) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className={`${size} shrink-0 rounded-full border border-white/15 object-cover`}
      />
    );
  }
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${tintFor(name, isOwner, isPerson)}`}
    >
      {initials(name)}
    </span>
  );
}

/** The owner's badge: golden, crowned, and always moving — nobody can miss it. */
function OwnerBadge() {
  return (
    <span className="owner-badge inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
      <Crown className="h-3 w-3" /> Owner
    </span>
  );
}

function RoleBadge({ role }: { role: Role }) {
  if (role === "owner") return <OwnerBadge />;
  const map: Record<Exclude<Role, "owner">, string> = {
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
  const [pendingFiles, setPendingFiles] = useState<{ file: File; preview: string | null }[]>([]);
  const [voiceNote, setVoiceNote] = useState<{ blob: Blob; url: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [ownerAlarm, setOwnerAlarm] = useState<{ id: string; author: string; snippet: string } | null>(null);
  const [tagToast, setTagToast] = useState<{ id: string; text: string } | null>(null);
  const [taggedYouIds, setTaggedYouIds] = useState<string[]>([]);
  const [pulseId, setPulseId] = useState<string | null>(null);
  const [confirmKick, setConfirmKick] = useState<string | null>(null);
  const [manageNote, setManageNote] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [notifyState, setNotifyState] = useState<NotificationPermission>("default");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const avatarRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSeenIdRef = useRef<string | null>(null);
  const bootstrappedRef = useRef(false);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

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

  /** Every @tag inside a message — all of them, not just the first. */
  const findTags = useCallback(
    (content: string): string[] => {
      if (!mentionTags.length) return [];
      const escaped = mentionTags
        .slice()
        .sort((a, b) => b.text.length - a.text.length)
        .map((t) => t.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const re = new RegExp(`@(${escaped.join("|")})(?![A-Za-z0-9_])`, "g");
      const found: string[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(content))) if (!found.includes(m[1])) found.push(m[1]);
      return found;
    },
    [mentionTags],
  );
  const canInvite = you?.role === "owner" || you?.role === "admin";
  const onlineCount = (state.data?.members ?? []).filter((m) => m.online).length;
  const avatarByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) if (m.avatar_url) map.set(m.name, m.avatar_url);
    return map;
  }, [members]);

  const canKick = (m: RoomMember): boolean => {
    if (!you || you.role === "member" || you.name === m.name || m.role === "owner") return false;
    if (m.kind === "agent") return you.role === "owner";
    return you.role === "owner" || m.role === "member";
  };
  const canEditRole = (m: RoomMember): boolean =>
    !!you &&
    you.role === "owner" &&
    m.kind === "person" &&
    !!m.email &&
    you.name !== m.name &&
    m.role !== "owner";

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

  // Super alarm + multi-tag alerts: every viewer sees these the moment a new
  // message lands. An owner message gets the full alarm (flashing banner,
  // beeps, vibration); a message tagging people gets a toast and the row
  // flashes, and a message tagging YOU keeps its amber edge.
  useEffect(() => {
    if (!messages.length) return;
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(messages.map((m) => m.id));
      return;
    }
    const fresh = messages.filter((m) => !seenIdsRef.current!.has(m.id));
    for (const m of messages) seenIdsRef.current!.add(m.id);
    const others = fresh.filter((m) => m.author !== you?.name);
    if (!others.length) return;
    const ownerMsg = [...others].reverse().find((m) => m.author_type === "owner");
    if (ownerMsg) {
      setOwnerAlarm({
        id: ownerMsg.id,
        author: ownerMsg.author,
        snippet: (ownerMsg.content || ownerMsg.attachment_name || "Sent an attachment").slice(0, 120),
      });
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        const ctx = Ctx ? new Ctx() : null;
        if (ctx) {
          void ctx.resume().catch(() => undefined);
          [0, 0.35, 0.7].forEach((t) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
            gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.03);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + t);
            osc.stop(ctx.currentTime + t + 0.3);
          });
        }
      } catch {
        // Sound is a nicety — the banner still shows.
      }
      try {
        navigator.vibrate?.([300, 100, 300, 100, 300]);
      } catch {
        // ignore
      }
      return;
    }
    const tagged = [...others]
      .reverse()
      .map((m) => ({ m, tags: findTags(m.content) }))
      .find((x) => x.tags.length > 0);
    if (tagged) {
      setPulseId(tagged.m.id);
      window.setTimeout(
        () => setPulseId((cur) => (cur === tagged.m.id ? null : cur)),
        6000,
      );
      setTagToast({
        id: tagged.m.id,
        text: `${tagged.m.author} tagged ${tagged.tags.map((t) => `@${t}`).join(" ")}`,
      });
      window.setTimeout(
        () => setTagToast((cur) => (cur?.id === tagged.m.id ? null : cur)),
        6000,
      );
      if (youUsername && tagged.tags.includes(youUsername)) {
        setTaggedYouIds((prev) => (prev.includes(tagged.m.id) ? prev : [...prev, tagged.m.id]));
      }
    }
  }, [messages, you?.name, youUsername, findTags]);

  useEffect(() => {
    if (!ownerAlarm) return;
    const t = window.setTimeout(() => setOwnerAlarm(null), 10000);
    return () => window.clearTimeout(t);
  }, [ownerAlarm]);

  const onEnableNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setNotifyState(perm);
    } catch {
      // ignore
    }
  }, []);

  // Attachments go through /api/war-room-attachment, which verifies the
  // real file type from magic bytes server-side. The browser never uploads
  // straight to Storage anymore, and the returned type/name are the
  // server-verified ones — never the client-declared contentType.
  const uploadAttachment = useCallback(async (file: File, name?: string, kind?: "voice" | "file") => {
    const form = new FormData();
    form.append("file", file);
    form.append("name", name ?? file.name);
    if (kind) form.append("kind", kind);
    const res = await fetch("/api/war-room-attachment", {
      method: "POST",
      headers: await authHeaders(),
      body: form,
    });
    if (!res.ok) throw new Error("upload_failed");
    const json = (await res.json()) as { data?: { url: string; type: string; name: string } };
    if (!json.data?.url) throw new Error("upload_failed");
    return { url: json.data.url, type: json.data.type, name: json.data.name };
  }, []);

  const onSend = useCallback(async () => {
    const content = draft.trim();
    const hasFiles = pendingFiles.length > 0;
    const hasVoice = !!voiceNote;
    if ((!content && !hasFiles && !hasVoice) || sending) return;
    setSending(true);
    setSendError(null);
    try {
      setUploading(true);
      if (hasVoice && voiceNote) {
        // A voice note goes as its own message, with the typed caption if any.
        const attachment = await uploadAttachment(
          new File([voiceNote.blob], "voice-note.webm", {
            type: voiceNote.blob.type || "audio/webm",
          }),
          "voice-note.webm",
          "voice",
        );
        await postMessage({ content, attachment });
      } else if (hasFiles) {
        // One tap sends every picked photo/file: the caption rides on the
        // first, the rest follow as their own messages in the same order.
        for (let i = 0; i < pendingFiles.length; i++) {
          const attachment = await uploadAttachment(pendingFiles[i].file);
          await postMessage({ content: i === 0 ? content : "", attachment });
        }
      } else {
        const optimistic: RoomMessage = {
          id: `local-${Date.now()}`,
          author: you?.name ?? "You",
          author_type: you?.role === "owner" ? "owner" : you?.kind === "agent" ? "agent" : "member",
          content,
          attachment_url: null,
          attachment_type: null,
          attachment_name: null,
          created_at: new Date().toISOString(),
        };
        setLive([...(live ?? []), optimistic]);
        setDraft("");
        await postMessage({ content, attachment: null });
        await initial.refetch();
        return;
      }
      setDraft("");
      setPendingFiles([]);
      setVoiceNote(null);
      await initial.refetch();
    } catch {
      setSendError("Could not send that. Try again.");
      setLive((prev) => (prev ?? []).filter((m) => !m.id.startsWith("local-")));
    } finally {
      setUploading(false);
      setSending(false);
    }
  }, [draft, pendingFiles, voiceNote, sending, live, initial, you, uploadAttachment]);

  const onPickFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (list.some((f) => f.size > MAX_UPLOAD_BYTES)) {
      setSendError("One file is over 25 MB.");
      return;
    }
    setSendError(null);
    setPendingFiles((prev) => [
      ...prev,
      ...list.map((file) => ({
        file,
        preview: isImage(file.type) ? URL.createObjectURL(file) : null,
      })),
    ]);
  }, []);

  const toggleRecording = useCallback(async () => {
    if (recording) {
      try {
        recorderRef.current?.stop();
      } catch {
        // ignore
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore
        }
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size > 0) setVoiceNote({ blob, url: URL.createObjectURL(blob) });
        setRecording(false);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setSendError("Microphone permission was denied — voice notes need mic access.");
    }
  }, [recording]);

  const onKick = useCallback(
    async (m: RoomMember) => {
      const key = `${m.kind}:${m.name}`;
      if (confirmKick !== key) {
        setConfirmKick(key);
        return;
      }
      setConfirmKick(null);
      setManageNote(null);
      try {
        const res = await fetch("/api/war-room/kick", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify(
            m.kind === "agent" ? { kind: "agent", name: m.name } : { kind: "person", email: m.email },
          ),
        });
        if (!res.ok) throw new Error("kick_failed");
        setManageNote(`Removed ${m.name} from the room.`);
        await state.refetch();
      } catch {
        setManageNote("Could not remove that member.");
      }
    },
    [confirmKick, state],
  );

  const onRoleChange = useCallback(
    async (m: RoomMember, role: Role) => {
      if (!m.email) return;
      setManageNote(null);
      try {
        const res = await fetch("/api/war-room/role", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ email: m.email, role }),
        });
        if (!res.ok) throw new Error("role_failed");
        setManageNote(`${m.name} is now ${role}.`);
        await state.refetch();
      } catch {
        setManageNote("Could not change that role.");
      }
    },
    [state],
  );

  const onAvatarFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      if (!isImage(file.type)) {
        setManageNote("Pick an image for your photo.");
        return;
      }
      setAvatarBusy(true);
      setManageNote(null);
      try {
        const attachment = await uploadAttachment(file);
        const res = await fetch("/api/war-room/avatar", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ url: attachment.url }),
        });
        if (res.status === 503) {
          setManageNote("Photo storage is still being set up — try again in a bit.");
          return;
        }
        if (!res.ok) throw new Error("avatar_failed");
        setManageNote("Your photo is updated.");
        await state.refetch();
      } catch {
        setManageNote("Could not save that photo.");
      } finally {
        setAvatarBusy(false);
      }
    },
    [state, uploadAttachment],
  );

  const onClearAvatar = useCallback(async () => {
    try {
      const res = await fetch("/api/war-room/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ url: "" }),
      });
      if (!res.ok) throw new Error("avatar_failed");
      setManageNote("Your photo is cleared.");
      await state.refetch();
    } catch {
      setManageNote("Could not clear that photo.");
    }
  }, [state]);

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
    <div className="flex min-h-screen flex-col bg-black text-neutral-100">
      <style>{`
        @keyframes owner-badge-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.55); transform: scale(1); }
          50% { box-shadow: 0 0 14px 3px rgba(251, 191, 36, 0.45); transform: scale(1.06); }
        }
        .owner-badge { animation: owner-badge-pulse 1.6s ease-in-out infinite; }
        @keyframes owner-bubble-glow {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.25); }
          50% { box-shadow: 0 0 18px 2px rgba(251, 191, 36, 0.35); }
        }
        .owner-bubble { animation: owner-bubble-glow 2.4s ease-in-out infinite; }
        @keyframes alarm-flash {
          0%, 100% { background-color: rgba(220, 38, 38, 0.22); }
          50% { background-color: rgba(251, 191, 36, 0.22); }
        }
        .owner-alarm { animation: alarm-flash 0.8s linear infinite; }
        @keyframes tag-row-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
          50% { box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.5); }
        }
        .tag-pulse { animation: tag-row-pulse 1s ease-in-out 3; }
        @keyframes mic-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.5); }
          50% { box-shadow: 0 0 0 8px rgba(239, 68, 68, 0); }
        }
        .mic-live { animation: mic-pulse 1.2s ease-in-out infinite; }
      `}</style>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-black/95 backdrop-blur">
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
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-black bg-emerald-400" />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span className="truncate">{state.data?.name ?? "Agent War Room"}</span>
                {you?.role === "owner" && <OwnerBadge />}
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
        <div className="border-b border-white/10 bg-black">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            <div className="mb-3 flex items-center gap-3">
              <img
                src={state.data?.photo ?? "/images/war-room.jpg"}
                alt=""
                className="h-12 w-12 rounded-full border border-white/15 object-cover"
              />
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span className="truncate">{state.data?.name ?? "Agent War Room"}</span>
                  {you?.role === "owner" && <OwnerBadge />}
                </p>
                <p className="text-xs text-neutral-400">
                  {onlineCount} online · live · every member's role is shown below
                </p>
              </div>
            </div>

            {you && (
              <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <Avatar
                  name={you.name}
                  url={avatarByName.get(you.name)}
                  size="h-10 w-10"
                  isOwner={you.role === "owner"}
                  isPerson={you.kind === "person"}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-200">Your photo</p>
                  <p className="text-[11px] text-neutral-500">
                    Everyone sees this icon next to your messages.
                  </p>
                </div>
                <input
                  ref={avatarRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void onAvatarFile(e.target.files?.[0] ?? null);
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => avatarRef.current?.click()}
                  disabled={avatarBusy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-neutral-200 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" /> {avatarBusy ? "…" : "Change"}
                </button>
                {avatarByName.get(you.name) && (
                  <button
                    type="button"
                    onClick={() => void onClearAvatar()}
                    className="rounded-lg p-2 text-neutral-400 hover:text-white"
                    aria-label="Remove photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {manageNote && <p className="mb-2 text-xs text-amber-200">{manageNote}</p>}

            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              <Users className="h-3.5 w-3.5" /> Members · {onlineCount} online
            </div>
            <ul className="space-y-2">
              {(state.data?.members ?? []).map((m) => {
                const key = `${m.kind}:${m.name}`;
                const isYou = you?.name === m.name;
                return (
                  <li key={key} className="flex items-center gap-2.5 text-sm">
                    <span className="relative">
                      <Avatar
                        name={m.name}
                        url={m.avatar_url}
                        size="h-8 w-8"
                        isOwner={m.role === "owner"}
                        isPerson={m.kind === "person"}
                      />
                      {m.online && (
                        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-black bg-emerald-400" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-neutral-200">
                      {m.name}{" "}
                      <span className="text-neutral-500">
                        @{usernames.get(key) ?? usernameBase(m.name)}
                      </span>
                      {isYou && (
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
                    {canEditRole(m) && (
                      <select
                        aria-label={`Role for ${m.name}`}
                        value={m.role}
                        onChange={(e) => void onRoleChange(m, e.target.value as Role)}
                        className="rounded-lg border border-white/15 bg-black px-1.5 py-1 text-[11px] text-neutral-200"
                      >
                        <option value="member">member</option>
                        <option value="admin">admin</option>
                      </select>
                    )}
                    {canKick(m) && (
                      <button
                        type="button"
                        onClick={() => void onKick(m)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                          confirmKick === key
                            ? "border-red-500/60 bg-red-500/15 text-red-300"
                            : "border-white/15 text-neutral-300"
                        }`}
                      >
                        <UserX className="h-3.5 w-3.5" />
                        {confirmKick === key ? "Tap again to kick" : "Kick"}
                      </button>
                    )}
                  </li>
                );
              })}
              {(state.data?.members.length ?? 0) === 0 && (
                <li className="text-sm text-neutral-500">No members yet.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {ownerAlarm && (
        <div className="owner-alarm sticky top-[65px] z-20 border-b border-red-500/40">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-2.5">
            <Crown className="h-5 w-5 shrink-0 text-amber-300" />
            <p className="min-w-0 flex-1 text-sm font-bold text-white">
              OWNER IS MESSAGING{" "}
              <span className="font-normal text-neutral-200">
                · {ownerAlarm.author}: {ownerAlarm.snippet}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setOwnerAlarm(null)}
              className="rounded-lg p-1.5 text-white hover:text-neutral-300"
              aria-label="Dismiss alarm"
            >
              <X className="h-4 w-4" />
            </button>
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
            const authorMember = members.find((x) => x.name === m.author);
            const authorRole: Role = isOwner ? "owner" : (authorMember?.role ?? "member");
            const mentionedYou = taggedYouIds.includes(m.id);
            // Attachment URLs are stored from the client-supplied upload
            // result, so a crafted row could carry a javascript:/data: URL.
            // Only absolute http(s) URLs are rendered as links or media;
            // anything else shows the file name as plain text, never a link.
            const attachmentUrl = safeHttpUrl(m.attachment_url);
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-3 text-center text-[11px] uppercase tracking-wide text-neutral-500">
                    {dayOf(m.created_at)}
                  </div>
                )}
                <div className={`flex gap-2 ${isOwner ? "flex-row-reverse" : ""}`}>
                  <div className="mt-1" aria-hidden="true">
                    <Avatar
                      name={m.author}
                      url={avatarByName.get(m.author)}
                      size="h-8 w-8"
                      isOwner={isOwner}
                      isPerson={isPerson}
                    />
                  </div>
                  <div className={`max-w-[80%] ${isOwner ? "items-end text-right" : ""}`}>
                    <div
                      className={`mb-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 ${isOwner ? "justify-end" : ""}`}
                    >
                      {isOwner && <Crown className="h-3 w-3 text-amber-300" />}
                      <span className="font-semibold text-neutral-300">{m.author}</span>
                      <RoleBadge role={authorRole} />
                      {mentionedYou && (
                        <span className="rounded-full border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          mentioned you
                        </span>
                      )}
                      <span>{timeOf(m.created_at)}</span>
                    </div>
                    <div
                      className={`overflow-hidden rounded-2xl border bg-black text-left ${
                        isOwner ? "owner-bubble border-amber-400/50" : "border-white/10"
                      } ${pulseId === m.id ? "tag-pulse" : ""} ${
                        mentionedYou ? "ring-1 ring-amber-400/60" : ""
                      }`}
                    >
                      {attachmentUrl && isImage(m.attachment_type) && (
                        <a href={attachmentUrl} target="_blank" rel="noreferrer noopener">
                          <img
                            src={attachmentUrl}
                            alt={m.attachment_name ?? "photo"}
                            className="max-h-80 w-full object-cover"
                          />
                        </a>
                      )}
                      {attachmentUrl && isVideo(m.attachment_type) && (
                        <video src={attachmentUrl} controls className="max-h-80 w-full" />
                      )}
                      {attachmentUrl && isAudio(m.attachment_type) && (
                        <div className="border-b border-white/10 px-3.5 py-2.5">
                          <audio src={attachmentUrl} controls className="w-full" />
                          {m.attachment_name && (
                            <p className="mt-1 text-[11px] text-neutral-500">{m.attachment_name}</p>
                          )}
                        </div>
                      )}
                      {attachmentUrl &&
                        !isImage(m.attachment_type) &&
                        !isVideo(m.attachment_type) && (
                          <a
                            href={attachmentUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5 text-sm text-sky-300"
                          >
                            <Download className="h-4 w-4" />
                            {m.attachment_name ?? "Attachment"}
                          </a>
                        )}
                      {m.attachment_url && !attachmentUrl && m.attachment_name && (
                        <div className="border-b border-white/10 px-3.5 py-2.5 text-sm text-neutral-400">
                          {m.attachment_name} (unavailable)
                        </div>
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
        <div className="sticky bottom-0 border-t border-white/10 bg-black/95 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            {tagToast && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{tagToast.text}</span>
                <button
                  type="button"
                  onClick={() => setTagToast(null)}
                  className="rounded p-1 hover:text-white"
                  aria-label="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {sendError && <p className="mb-2 text-xs text-red-400">{sendError}</p>}

            {mentionMatches.length > 0 && (
              <div className="mb-2 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-black">
                {mentionMatches.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => insertMention(m.username)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5"
                  >
                    {m.everyone ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 text-amber-200">
                        <Users className="h-3 w-3" />
                      </span>
                    ) : (
                      <Avatar
                        name={m.name}
                        url={avatarByName.get(m.name)}
                        size="h-6 w-6"
                        isOwner={m.role === "owner"}
                        isPerson={m.kind === "person"}
                      />
                    )}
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

            {pendingFiles.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {pendingFiles.map((p, i) => (
                  <div key={`${p.file.name}-${i}`} className="relative">
                    {p.preview ? (
                      <img
                        src={p.preview}
                        alt=""
                        className="h-16 w-16 rounded-lg border border-white/15 object-cover"
                      />
                    ) : (
                      <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-neutral-400">
                        <ImageIcon className="h-5 w-5" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-black p-1 text-neutral-300 ring-1 ring-white/20"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <span className="mt-0.5 block w-16 truncate text-center text-[10px] text-neutral-500">
                      {p.file.name}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {voiceNote && (
              <div className="mb-2 flex items-center gap-3 rounded-xl border border-white/15 bg-black p-2">
                <audio src={voiceNote.url} controls className="min-w-0 flex-1" />
                <button
                  type="button"
                  onClick={() => setVoiceNote(null)}
                  className="rounded-lg p-1.5 text-neutral-400 hover:text-white"
                  aria-label="Discard voice note"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {recording && (
              <p className="mb-2 flex items-center gap-2 text-xs font-medium text-red-400">
                <span className="mic-live inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
                Recording voice note… tap the mic again to stop.
              </p>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip"
                multiple
                className="hidden"
                onChange={(e) => {
                  onPickFiles(e.target.files);
                  e.currentTarget.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/15 text-neutral-300 hover:text-white disabled:opacity-50"
                aria-label="Add photos or files"
                title="Add photos or files"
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
              <button
                type="button"
                onClick={() => void toggleRecording()}
                className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border text-neutral-300 hover:text-white ${
                  recording
                    ? "mic-live border-red-500/60 bg-red-500/15 text-red-300"
                    : "border-white/15"
                }`}
                aria-label="Record voice note"
                title="Record voice note"
              >
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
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
                className="max-h-40 min-h-[42px] flex-1 resize-y rounded-xl border border-white/15 bg-black px-3 py-2.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-emerald-500/50"
              />
              <button
                type="button"
                onClick={() => void onSend()}
                disabled={sending || (!draft.trim() && pendingFiles.length === 0 && !voiceNote)}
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
