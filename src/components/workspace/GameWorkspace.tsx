import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Code2,
  ExternalLink,
  Fullscreen,
  Gamepad2,
  MessagesSquare,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Share2,
  Terminal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { publishGame, type GamePlan } from "@/lib/games.functions";
import { listProjectFiles } from "@/lib/projects.functions";
import { UserMenu } from "@/components/cosmic/user-menu";
import { ConsolePanel } from "@/components/agent/run/ConsolePanel";
import type { Activity } from "@/components/agent/activity";
import { GameFrame } from "./GameFrame";
import { BuildChat, type BuiltSite } from "./BuildChat";
import { ShareDialog } from "./ShareDialog";
import { GameSwitcher } from "./GameSwitcher";
import "./game-studio.css";

export type GameWorkspaceRecord = {
  id: string;
  title: string;
  genre?: string;
  published?: boolean;
  plan?: GamePlan | null;
};
export type GameWorkspaceProps = {
  projectId: string;
  projectName: string;
  projectPrompt?: string | null;
  game: GameWorkspaceRecord | null;
  initialPrompt?: string | null;
  templateId?: string;
  html: string;
  onSite: (site: BuiltSite) => void;
  onVerifiedEdit?: () => void;
};

const tabs = [
  ["chat", "Chat", MessagesSquare],
  ["preview", "Play", Gamepad2],
  ["files", "Files", Code2],
] as const;
type Tab = (typeof tabs)[number][0];

function Terrain() {
  const line = (n: number) => {
    const points = Array.from({ length: 101 }, (_, i) => {
      const x = i * 8,
        y =
          88 +
          n * 4.5 -
          (Math.sin(i * 0.12 + n * 0.08) + Math.cos(i * 0.27 + n * 0.1) * 0.33 + 1.5) *
            (Math.abs(i - 50) * 0.94 + 8);
      return x + "," + y.toFixed(1);
    });
    return "M" + points.join(" L") + " L800,220 L0,220 Z";
  };
  return (
    <svg viewBox="0 0 800 220" aria-hidden="true" className="gs-landscape">
      <defs>
        <linearGradient id="gs-sunset" x2="0" y2="1">
          <stop stopColor="#c2ff86" />
          <stop offset="1" stopColor="#395d39" />
        </linearGradient>
      </defs>
      <circle cx="400" cy="77" r="47" fill="url(#gs-sunset)" />
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={line(i)}
          fill="#0c100f"
          stroke="#91c792"
          strokeOpacity={0.68 - i * 0.017}
          strokeWidth=".8"
        />
      ))}
    </svg>
  );
}

export function GameWorkspace({
  projectId,
  projectName,
  projectPrompt,
  game,
  initialPrompt,
  templateId,
  html,
  onSite,
  onVerifiedEdit,
}: GameWorkspaceProps) {
  const qc = useQueryClient();
  const publish = useServerFn(publishGame);
  const [publishing, setPublishing] = useState(false);
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [full, setFull] = useState(false);
  const [restart, setRestart] = useState(0);
  const [source, setSource] = useState("");
  const latestParts = useRef<unknown[]>([]);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [details, setDetails] = useState<{ activity: Activity; parts: unknown[] } | null>(null);
  const [playing, setPlaying] = useState(html);
  const wasBusy = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [frameError, setFrameError] = useState("");
  const files = useQuery({
    queryKey: ["project-files", projectId],
    queryFn: () => listProjectFiles({ data: { id: projectId } }),
  });
  const selected = files.data?.find((file) => file.path === source) ?? files.data?.[0];
  const title = game?.title || projectName;
  const step =
    activity?.timelineEntries.at(-1) || activity?.steps.find((s) => s.status === "running")?.label;
  const brief =
    game?.plan?.concept ||
    projectPrompt?.split("\n")[0]?.replace(/^Build a complete, playable 3D browser game: /, "") ||
    title;
  useEffect(() => {
    if (wasBusy.current && !busy) onVerifiedEdit?.();
    wasBusy.current = busy;
  }, [busy, onVerifiedEdit]);
  useEffect(() => {
    if (!busy && html && html !== playing) {
      if (!playing) setTab("preview");
      setLoaded(false);
      setPlaying(html);
      setFrameError("");
    }
  }, [html, busy, playing]);
  useEffect(() => {
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, []);
  async function publishNow() {
    if (!game || !loaded || publishing || busy || !playing || frameError) return;
    setPublishing(true);
    try {
      await publish({ data: { gameId: game.id, published: true } });
      void qc.invalidateQueries({ queryKey: ["game-project", projectId] });
      void qc.invalidateQueries({ queryKey: ["games"] });
      toast.success("Game published");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not publish game");
    } finally {
      setPublishing(false);
    }
  }
  return (
    <main className="gs" data-tab={tab} data-focus={full}>
      <header className="gs-header">
        <Link to="/agent/games" aria-label="Back to games">
          <ArrowLeft />
        </Link>
        <strong>Game studio</strong>
        <GameSwitcher projectId={projectId} />
        <span className="gs-spacer" />
        <Link className="gs-home" to="/dashboard">
          Dashboard
        </Link>
        <button aria-label="Share project" title="Share" onClick={() => setShare(true)}>
          <Share2 />
        </button>
        {game?.published ? (
          <a href={"/play/" + game.id} target="_blank" rel="noreferrer" className="gs-publish">
            Arcade <ExternalLink />
          </a>
        ) : (
          <button
            className="gs-publish"
            disabled={!playing || !loaded || busy || publishing || !!frameError}
            onClick={publishNow}
          >
            {publishing ? "Publishing…" : "Publish"}
          </button>
        )}
        <UserMenu />
      </header>
      <div className="gs-tools">
        <span className="gs-signal" data-busy={busy} role="status">
          {busy
            ? "Building"
            : frameError
              ? "Preview error"
              : playing
                ? "Saved preview"
                : "Game agent"}
        </span>
        <nav aria-label="Game studio views">
          {tabs.map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="gs-grid">
        <section aria-label="Game conversation" className="gs-chat">
          <div className="gs-brief">
            <small>{game?.genre || "Game"} · 3D STUDIO</small>
            <h1 title={title}>{title}</h1>
            {brief !== title && <p>{brief}</p>}
            {activity && (
              <button
                aria-label="Inspect build activity"
                onClick={() => setDetails({ activity, parts: latestParts.current })}
              >
                <Terminal />
              </button>
            )}
          </div>
          {frameError && <p className="gs-warning">Playtest error · {frameError}</p>}
          <BuildChat
            projectId={projectId}
            isGame
            initialPrompt={initialPrompt}
            gameBrief={!playing ? projectPrompt : null}
            templateId={templateId}
            onSite={onSite}
            onVerifiedEdit={onVerifiedEdit}
            onFilesSaved={onVerifiedEdit}
            onBusyChange={setBusy}
            onActivityChange={(current, parts) => {
              latestParts.current = parts ?? [];
              setActivity(current);
            }}
            activityOpen={!!details}
            onOpenActivity={(activity, parts) => setDetails({ activity, parts: parts ?? [] })}
          />
          {details && (
            <div className="gs-log">
              <button onClick={() => setDetails(null)}>
                <X />
                Back to chat
              </button>
              <ConsolePanel
                activity={activity ?? details.activity}
                parts={details.parts}
                onClose={() => setDetails(null)}
              />
            </div>
          )}
        </section>
        <section aria-label="Game player" className="gs-player">
          <div className="gs-row">
            <span>{tab === "files" ? "Project files" : "Playtest"}</span>
            <span className="gs-spacer" />
            {tab === "files" ? (
              <button onClick={() => void files.refetch()}>
                <RefreshCw />
                Refresh
              </button>
            ) : (
              <>
                <button
                  disabled={!playing}
                  onClick={() => {
                    setLoaded(false);
                    setRestart((n) => n + 1);
                    setFrameError("");
                  }}
                >
                  <RotateCcw />
                  Restart
                </button>
                <button
                  aria-label={full ? "Exit focus" : "Focus game"}
                  onClick={() => {
                    setTab("preview");
                    setFull(!full);
                  }}
                >
                  {full ? <Minimize2 /> : <Fullscreen />}
                </button>
              </>
            )}
          </div>
          <div className="gs-stage" hidden={tab === "files"}>
            {playing ? (
              <GameFrame
                key={restart}
                title={title}
                html={playing}
                className="gs-frame"
                onError={setFrameError}
                onReady={setLoaded}
              />
            ) : (
              <div className="gs-empty">
                <Terrain />
                <h2>{busy ? "Building your game" : "Your playtest area"}</h2>
                <p>
                  {busy
                    ? step || "Waiting for the first saved game."
                    : "Build from the brief in chat. Your game will appear here when the build returns a preview."}
                </p>
                <button onClick={() => setTab("chat")}>
                  <MessagesSquare />
                  Open chat
                </button>
              </div>
            )}
            {frameError && (
              <div role="alert" className="gs-issue">
                {frameError}{" "}
                <button
                  onClick={() => {
                    setFull(false);
                    setTab("chat");
                  }}
                >
                  Review in chat
                </button>
              </div>
            )}
          </div>
          {tab === "files" && (
            <div className="gs-files">
              {files.isError ? (
                <p role="alert">Could not load files. Try Refresh.</p>
              ) : selected ? (
                <>
                  <select
                    aria-label="Game source"
                    value={selected.path}
                    onChange={(event) => setSource(event.target.value)}
                  >
                    {files.data?.map((f) => (
                      <option key={f.path}>{f.path}</option>
                    ))}
                  </select>
                  <pre tabIndex={0}>{selected.content}</pre>
                </>
              ) : (
                <p>
                  {files.isLoading ? "Loading files…" : "Files will appear after the first save."}
                </p>
              )}
            </div>
          )}
        </section>
      </div>
      <ShareDialog projectId={projectId} projectName={title} open={share} onOpenChange={setShare} />
    </main>
  );
}
