import { Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Gamepad2,
  Play,
  RotateCcw,
  Maximize2,
  Minimize2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelRightClose,
  PanelLeftOpen,
  PanelRightOpen,
  MessageSquare,
  Sparkles,
  Rocket,
  Globe,
  Users,
  Check,
  Loader2,
  Code2,
  ListChecks,
  Eye,
  GripVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BuildChat, type BuiltSite } from "@/components/workspace/BuildChat";
import { BuildLoader } from "@/components/workspace/BuildLoader";
import { GameSwitcher } from "@/components/workspace/GameSwitcher";
import { ShareDialog } from "@/components/workspace/ShareDialog";
import { UserMenu } from "@/components/cosmic/user-menu";
import { LiveClock } from "@/components/cosmic/cosmic-background";
import { ConsolePanel } from "@/components/agent/run/ConsolePanel";
import { publishGame, type GameRow, type GamePlan } from "@/lib/games.functions";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import type { Activity } from "@/components/agent/activity";
import { PHASE_HUE } from "@/lib/agent-phase";
import { observeGamePreview, type GamePreviewStatus } from "@/lib/game-preview";

export type GameWorkspaceRecord = {
  id: string;
  title: string;
  creator?: string;
  genre?: string;
  emoji?: string;
  gradient?: string;
  plays?: number;
  featured?: boolean;
  status?: string;
  published?: boolean;
  project_id?: string | null;
  plan?: GamePlan | null;
  thumbnail_url?: string | null;
  created_at?: string;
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

const DEFAULT_SPLIT_RATIO = 55; // 55% preview / 45% chat
const MIN_RATIO = 25;
const MAX_RATIO = 75;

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
  const publishGameFn = useServerFn(publishGame);

  // Split ratio persisted in localStorage per project
  const splitStorageKey = `bw_game_split_${projectId}`;
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_SPLIT_RATIO;
    try {
      const stored = localStorage.getItem(splitStorageKey);
      if (stored) {
        const val = Number(stored);
        if (!isNaN(val) && val >= MIN_RATIO && val <= MAX_RATIO) {
          return val;
        }
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_SPLIT_RATIO;
  });

  const [collapsedPane, setCollapsedPane] = useState<"none" | "left" | "right">("none");
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Mobile (< lg) tab switch: "preview" (Game) vs "chat"
  const [mobileTab, setMobileTab] = useState<"preview" | "chat">("preview");

  // Agent activity & busy state
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [activityParts, setActivityParts] = useState<unknown[]>([]);
  const [activityOpen, setActivityOpen] = useState(false);

  // Fullscreen preview mode
  const [previewFull, setPreviewFull] = useState(false);

  // Share dialog
  const [shareOpen, setShareOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Preview iframe state & auto-refresh
  // renderedHtml is what is currently rendered in the sandboxed iframe.
  const [renderedHtml, setRenderedHtml] = useState<string>(html);
  const [previewNonce, setPreviewNonce] = useState(1);
  const pendingHtmlRef = useRef<string | null>(null);
  const wasBusyRef = useRef(false);
  const gameFrameRef = useRef<HTMLIFrameElement>(null);
  const monitoredHtml = useMemo(
    () => renderedHtml ? observeGamePreview(renderedHtml, previewNonce) : "",
    [renderedHtml, previewNonce],
  );
  const [previewReport, setPreviewReport] = useState<{ revision: number; status: GamePreviewStatus }>();
  const previewStatus = previewReport?.revision === previewNonce ? previewReport.status : "starting";
  useEffect(() => {
    if (!monitoredHtml) return;
    const timeout = window.setTimeout(() => {
      setPreviewReport((previous) => previous?.revision === previewNonce
        ? previous
        : { revision: previewNonce, status: "unconfirmed" });
    }, 12000);

    const report = (event: MessageEvent) => {
      if (event.source !== gameFrameRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.type !== "bw-game-preview" || data.revision !== previewNonce) return;
      if (data.status !== "ready" && data.status !== "error") return;
      const status: GamePreviewStatus = data.status;
      setPreviewReport({ revision: previewNonce, status });
    };
    window.addEventListener("message", report);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", report);
    };
  }, [monitoredHtml, previewNonce]);

  // Single chat pane until the first game exists, then slide into the split.
  const awaitingGame = !renderedHtml;
  useEffect(() => {
    setMobileTab(awaitingGame ? "chat" : "preview");
  }, [awaitingGame]);

  // Auto-refresh logic:
  // While agent is mid-build (busy === true), avoid reloading the iframe;
  // stage incoming new html into pendingHtmlRef instead.
  // When agent finishes building (busy transitions true -> false), update the iframe!
  useEffect(() => {
    if (html && !renderedHtml) {
      setRenderedHtml(html);
      setPreviewNonce((n) => n + 1);
      return;
    }

    if (busy) {
      // Stash pending html so we do not interrupt active gameplay during build
      if (html && html !== renderedHtml) {
        pendingHtmlRef.current = html;
      }
    } else {
      // If we are not busy, apply directly
      if (html && html !== renderedHtml) {
        setRenderedHtml(html);
        setPreviewNonce((n) => n + 1);
        pendingHtmlRef.current = null;
      }
    }
  }, [html, busy, renderedHtml]);

  // Transition from busy -> not busy
  useEffect(() => {
    if (wasBusyRef.current && !busy) {
      // Agent just finished build round!
      if (pendingHtmlRef.current && pendingHtmlRef.current !== renderedHtml) {
        setRenderedHtml(pendingHtmlRef.current);
        setPreviewNonce((n) => n + 1);
        pendingHtmlRef.current = null;
      }
    }
    wasBusyRef.current = busy;
  }, [busy, renderedHtml]);

  const handleRestartGame = useCallback(() => {
    setPreviewNonce((n) => n + 1);
    toast.success("Game restarted");
  }, []);

  const handlePublishGame = useCallback(async () => {
    if (!game?.id) {
      toast.error("No game record found for this project.");
      return;
    }
    setPublishing(true);
    try {
      await publishGameFn({ data: { gameId: game.id, published: true } });
      qc.invalidateQueries({ queryKey: ["game-project", projectId] });
      qc.invalidateQueries({ queryKey: ["game", game.id] });
      qc.invalidateQueries({ queryKey: ["games"] });
      toast.success("Game published! Now playable in the arcade.", {
        action: {
          label: "Play",
          onClick: () => window.open(`/play/${game.id}`, "_blank"),
        },
      });
    } catch (e) {
      toast.error((e as Error)?.message ?? "Failed to publish game");
    } finally {
      setPublishing(false);
    }
  }, [game?.id, publishGameFn, qc, projectId]);

  // Dragging divider handler
  const startDragging = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      setIsDragging(true);
      if (collapsedPane !== "none") {
        setCollapsedPane("none");
      }

      const onMove = (clientX: number) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const rawPct = ((clientX - rect.left) / rect.width) * 100;
        const clamped = Math.max(MIN_RATIO, Math.min(MAX_RATIO, Math.round(rawPct)));
        setSplitRatio(clamped);
        try {
          localStorage.setItem(splitStorageKey, String(clamped));
        } catch {
          /* ignore */
        }
      };

      const handleMouseMove = (moveEvent: MouseEvent) => {
        onMove(moveEvent.clientX);
      };

      const handleTouchMove = (moveEvent: TouchEvent) => {
        if (moveEvent.touches[0]) {
          onMove(moveEvent.touches[0].clientX);
        }
      };

      const stopDragging = () => {
        setIsDragging(false);
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", stopDragging);
        window.removeEventListener("touchmove", handleTouchMove);
        window.removeEventListener("touchend", stopDragging);
      };

      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", stopDragging);
      window.addEventListener("touchmove", handleTouchMove);
      window.addEventListener("touchend", stopDragging);
    },
    [collapsedPane, splitStorageKey],
  );

  const isPublished = !!game?.published;

  return (
    <div className="agent-black workspace-root bw-game-mode relative flex h-[100dvh] flex-col overflow-hidden bg-[#0c0c0e] text-white">
      <div aria-hidden className="fx-aurora" />
      <LiveClock />

      {/* ── Dragging Glass Overlay to capture pointer events over iframe ── */}
      {isDragging && (
        <div
          className="fixed inset-0 z-[120] cursor-col-resize select-none"
          style={{ userSelect: "none" }}
        />
      )}

      {/* ── Violet GAME BUILDER Top Bar Chrome ── */}
      <header className="relative z-[70] flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#0e0e12]/90 px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/agent/games"
            className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 transition hover:bg-white/10"
            title="Black Whole Game Builder Arcade"
          >
            <Gamepad2 className="h-4 w-4 text-zinc-300" />
            <span className="text-[12px] font-bold tracking-[0.14em] text-zinc-100">
              GAME BUILDER
            </span>
          </Link>

          {/* Play / Create + Dashboard navigation */}
          <nav className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] p-1 sm:flex">
            {game?.id && (
              <a
                href={`/play/${game.id}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white"
                title="Play this game in the arcade"
              >
                <Play className="h-3 w-3 text-emerald-400" /> Play
              </a>
            )}
            <Link
              to="/agent/games"
              className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
              title="Plan or build another game"
            >
              <Sparkles className="h-3 w-3 text-zinc-300" /> Create
            </Link>
            <Link
              to="/dashboard"
              className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-zinc-400 transition hover:bg-white/10 hover:text-white"
              title="Return to Black Whole Dashboard"
            >
              Dashboard
            </Link>
          </nav>

          <span className="hidden text-zinc-700 sm:inline">/</span>
          <GameSwitcher projectId={projectId} />
        </div>

        {/* Right header actions */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Mobile Tab Switcher (< lg) */}
          <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab("preview")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                mobileTab === "preview"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" /> Game
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("chat")}
              className={`relative flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                mobileTab === "chat"
                  ? "bg-white text-black shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Chat
              {busy && <span className="h-1.5 w-1.5 rounded-full bg-zinc-300 animate-ping" />}
            </button>
          </div>

          {/* Working indicator */}
          {busy && (
            <span className="mr-1 hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-100 xl:flex">
              <span className="h-2 w-2 rounded-full bg-zinc-300 animate-pulse" />
              <span>{activity?.phase ? activity.phase.note : "Game agent working…"}</span>
            </span>
          )}

          {/* Publish Button */}
          {game?.id && (
            <Button
              type="button"
              size="sm"
              variant={isPublished ? "outline" : "default"}
              onClick={handlePublishGame}
              disabled={publishing || !renderedHtml}
              className={
                isPublished
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "bg-white hover:bg-zinc-200 text-black"
              }
              title={isPublished ? "Game is published to arcade" : "Publish game to public arcade"}
            >
              {publishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPublished ? (
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Rocket className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{isPublished ? "Published" : "Publish Game"}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShareOpen(true)}
            className="border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            title="Share this game project"
          >
            <Users className="h-4 w-4" />
            <span className="hidden sm:inline">Share</span>
          </Button>

          <UserMenu />
        </div>
      </header>

      {/* ── Main Two-Pane Split Body ── */}
      <div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* ═════════════════════════════════════════════════════════════════════
            LEFT PANE: Live Game Preview
           ═════════════════════════════════════════════════════════════════════ */}
        <section
          style={{
            width:
              collapsedPane === "left"
                ? "0%"
                : collapsedPane === "right"
                  ? "100%"
                  : awaitingGame
                    ? "0%"
                    : `${splitRatio}%`,
          }}
          className={`relative min-w-0 flex-col bg-[#08080a] transition-[width] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isDragging ? "duration-0" : "duration-700"} ${
            previewFull
              ? "fixed inset-0 z-[80] flex w-full"
              : collapsedPane === "left"
                ? "hidden"
                : "hidden lg:flex"
          } ${mobileTab === "preview" ? "flex w-full" : ""}`}
        >
          {/* Preview Toolbar */}
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#111116] px-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="text-base">{game?.emoji ?? "🎮"}</span>
              <span className="truncate text-xs font-semibold text-zinc-200">
                {game?.title || projectName}
              </span>
              <span className="rounded-full border border-white/10 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                {game?.genre ?? "Arcade"}
              </span>
              {isPublished && (
                <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Subtle building shimmer indicator */}
              {busy && renderedHtml && (
                <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-100 shadow-sm">
                  <Sparkles className="h-3 w-3 animate-spin text-zinc-300" />
                  <span className="hidden sm:inline">Building update…</span>
                </div>
              )}

              {/* Replay/Restart Game button */}
              <button
                type="button"
                onClick={handleRestartGame}
                disabled={!renderedHtml}
                aria-label="Restart game"
                title="Restart game preview"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              {/* Open in /play public route */}
              {game?.id && (
                <a
                  href={`/play/${game.id}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Open playable arcade page in new tab"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {/* Fullscreen button */}
              <button
                type="button"
                onClick={() => setPreviewFull((v) => !v)}
                title={previewFull ? "Exit fullscreen" : "Fullscreen preview"}
                aria-label={previewFull ? "Exit fullscreen" : "Fullscreen preview"}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                {previewFull ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Collapse Left Pane button */}
              <button
                type="button"
                onClick={() => setCollapsedPane("left")}
                title="Collapse game preview"
                aria-label="Collapse game preview"
                className="hidden h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-zinc-400 transition hover:bg-white/10 hover:text-white lg:flex"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Preview Canvas Area */}
          <div className="relative min-h-0 flex-1 bg-[#09090c]">
            {/* Mid-build subtle shimmer line across top of canvas */}
            {busy && renderedHtml && (
              <div className="absolute inset-x-0 top-0 z-30 h-1 overflow-hidden bg-white/10">
                <div className="h-full w-full bg-zinc-400 animate-[shimmer_1.5s_infinite]" />
              </div>
            )}

            {renderedHtml && (
              <div role="status" className="pointer-events-none absolute bottom-3 right-3 z-20 max-w-[90%] rounded-full border border-white/10 bg-black/80 px-3 py-1 text-[11px] text-zinc-200">
                {previewStatus === "ready" && "First frame rendered"}
                {previewStatus === "starting" && "Starting preview…"}
                {previewStatus === "unconfirmed" && "Preview ready signal unavailable"}
                {previewStatus === "error" && "Game reported a runtime error"}
              </div>
            )}
            {renderedHtml ? (
              <iframe
                ref={gameFrameRef}
                key={previewNonce}
                title={game?.title ?? projectName}
                srcDoc={monitoredHtml}
                // Same sandbox permissions as the public player route /play/$gameId.
                // No allow-same-origin: the framed game is AI-generated HTML, so
                // it must stay a unique opaque origin and never read the parent
                // page, localStorage or session tokens. Pointer lock works
                // without same-origin.
                sandbox="allow-scripts allow-pointer-lock"
                className="h-full w-full border-0 bg-[#0c0c0c]"
              />
            ) : (
              /* First-run state: stylish placeholder */
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                {busy ? (
                  <div className="w-full max-w-md -mt-16">
                    <BuildLoader
                      title="Building your game"
                      mark={<Gamepad2 className="h-6 w-6 text-zinc-200" />}
                      hints={[
                        "Ask for changes in the chat while the build runs",
                        "The first playable preview appears here",
                        "The Game Builder agent is assembling the loop, controls, audio and physics",
                        "You can steer the build at any time — it re-runs safely",
                      ]}
                    />
                  </div>
                ) : (
                <>
                <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-white/20 bg-white/5 text-zinc-300">
                  <Gamepad2 className="h-10 w-10 animate-pulse" />
                  <span className="absolute -inset-1 rounded-3xl border border-white/15 animate-ping opacity-30" />
                </div>
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  Your game is being built
                </h2>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  The first playable preview appears here. The Game Builder agent is assembling the
                  game loop, controls, audio, and physics.
                </p>
                </>
                )}

                {game?.plan?.concept && (
                  <div className="mt-6 max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                      Game Plan Concept
                    </p>
                    <p className="mt-1 text-xs text-zinc-300">{game.plan.concept}</p>
                    {game.plan.mechanics && game.plan.mechanics.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {game.plan.mechanics.slice(0, 4).map((m, i) => (
                          <span
                            key={i}
                            className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-6 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-500">
                  <Sparkles className="h-3.5 w-3.5 text-zinc-300 animate-spin" />
                  <span>Agent standing by in chat</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ═════════════════════════════════════════════════════════════════════
            VERTICAL DRAGGABLE DIVIDER (Desktop only)
           ═════════════════════════════════════════════════════════════════════ */}
        {collapsedPane === "none" && (
          <div
            onMouseDown={startDragging}
            onTouchStart={startDragging}
            role="separator"
            aria-orientation="vertical"
            aria-valuenow={splitRatio}
            aria-label="Resize workspace panes"
            className="group relative hidden w-2 shrink-0 cursor-col-resize select-none items-center justify-center bg-[#0d0d10] transition-colors hover:bg-white/10 lg:flex"
          >
            {/* Visual hair-line border */}
            <div className="absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-white/[0.12] group-hover:bg-white/40" />

            {/* Grab handle indicator */}
            <div className="z-10 flex h-8 w-4 items-center justify-center rounded-full border border-white/15 bg-[#181820] text-zinc-400 shadow-md transition group-hover:border-white/40 group-hover:text-white">
              <GripVertical className="h-3 w-3" />
            </div>
          </div>
        )}

        {/* Restore Buttons when a pane is collapsed */}
        {collapsedPane === "left" && (
          <div className="hidden border-r border-white/10 bg-[#121216] lg:block">
            <button
              type="button"
              onClick={() => setCollapsedPane("none")}
              className="flex h-full w-8 items-center justify-center text-zinc-400 transition hover:bg-white/10 hover:text-white"
              title="Expand game preview"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════════
            RIGHT PANE: Game Agent Chat
           ═════════════════════════════════════════════════════════════════════ */}
        <section
          style={{
            width:
              collapsedPane === "right"
                ? "0%"
                : collapsedPane === "left" || awaitingGame
                  ? "100%"
                  : `${100 - splitRatio}%`,
          }}
          className={`relative min-w-0 flex-col border-l border-white/[0.08] bg-[#0c0c10] transition-[width] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isDragging ? "duration-0" : "duration-700"} ${
            collapsedPane === "right" ? "hidden" : "hidden lg:flex"
          } ${mobileTab === "chat" ? "flex w-full" : ""}`}
        >
          {/* Chat Toolbar Header */}
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#111116] px-3 sm:px-4">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-4 w-4 text-zinc-300" />
              <span className="text-xs font-semibold text-white">Game Agent Chat</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                Specialist
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {activityOpen && (
                <button
                  type="button"
                  onClick={() => setActivityOpen(false)}
                  className="rounded-md border border-white/10 px-2 py-1 text-xs font-medium text-zinc-400 hover:text-white"
                >
                  Back to chat
                </button>
              )}

              {/* Collapse Right Pane button */}
              <button
                type="button"
                onClick={() => setCollapsedPane("right")}
                title="Collapse chat"
                aria-label="Collapse chat pane"
                className="hidden h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-zinc-400 transition hover:bg-white/10 hover:text-white lg:flex"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="relative min-h-0 flex-1 flex flex-col overflow-hidden">
            {activityOpen && activity && (
              <ConsolePanel
                activity={activity}
                parts={activityParts}
                onClose={() => setActivityOpen(false)}
              />
            )}
            <div className={activityOpen && activity ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
              <BuildChat
                projectId={projectId}
                initialPrompt={initialPrompt}
                templateId={templateId}
                onSite={onSite}
                isGame={true}
                activityOpen={activityOpen}
                onBusyChange={setBusy}
                onVerifiedEdit={onVerifiedEdit}
                onActivityChange={setActivity}
                onOpenActivity={(a, p) => {
                  setActivity(a);
                  setActivityParts(p ?? []);
                  setActivityOpen(true);
                }}
              />
            </div>
          </div>
        </section>

        {/* Restore button when right pane is collapsed */}
        {collapsedPane === "right" && (
          <div className="hidden border-l border-white/10 bg-[#121216] lg:block">
            <button
              type="button"
              onClick={() => setCollapsedPane("none")}
              className="flex h-full w-8 items-center justify-center text-zinc-400 transition hover:bg-white/10 hover:text-white"
              title="Expand agent chat"
            >
              <PanelRightOpen className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <ShareDialog
        projectId={projectId}
        projectName={game?.title ?? projectName}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </div>
  );
}
