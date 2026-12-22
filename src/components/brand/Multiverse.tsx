import { useEffect, useRef, useState } from "react";
import { Play, SkipForward } from "lucide-react";
import type Hls from "hls.js";

const SEEN = "bw.multiverse.seen.v1";
const poster = "/film/cover.jpg";
type Quality = "hd" | "uhd";
let shown = false;

function rememberVisit() {
  if (shown) return false;
  try {
    if (localStorage.getItem(SEEN)) return false;
    localStorage.setItem(SEEN, "1");
  } catch {
    // Avoid repeatedly interrupting visitors who have disabled storage.
    return false;
  }
  shown = true;
  return true;
}

function Player({
  quality,
  intro,
  onClose,
}: {
  quality: Quality;
  intro?: boolean;
  onClose?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [usingHD, setUsingHD] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const resume = useRef(0);
  const wasPlaying = useRef(true);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let stream: Hls | undefined;
    let active = true;
    let current = quality;
    setFailed(false);
    setUsingHD(false);

    function rememberPosition() {
      if (video && video.currentTime > 0) resume.current = video.currentTime;
    }
    const ready = () => {
      if (resume.current && resume.current < video.duration) video.currentTime = resume.current;
      if (wasPlaying.current)
        void video.play().catch(() => {
          /* Native controls remain available. */
        });
    };
    const fail = () => {
      if (!active) return;
      if (current === "uhd") {
        rememberPosition();
        current = "hd";
        setUsingHD(true);
        void load();
      } else {
        setFailed(true);
      }
    };
    async function load() {
      if (!video || !active) return;
      stream?.destroy();
      const source = "/film/" + current + "/index.m3u8";
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = source;
        return;
      }
      try {
        const { default: Hls } = await import("hls.js");
        if (!active) return;
        if (!Hls.isSupported()) {
          setFailed(true);
          return;
        }
        stream = new Hls({ maxBufferLength: 12, maxMaxBufferLength: 20, backBufferLength: 10 });
        stream.on(Hls.Events.ERROR, (_, event) => {
          if (event.fatal) fail();
        });
        stream.loadSource(source);
        stream.attachMedia(video);
      } catch {
        fail();
      }
    }
    video.addEventListener("loadedmetadata", ready);
    video.addEventListener("error", fail);
    void load();
    return () => {
      active = false;
      rememberPosition();
      wasPlaying.current = !video.paused || !!video.error || !video.currentTime;
      video.removeEventListener("loadedmetadata", ready);
      video.removeEventListener("error", fail);
      stream?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [quality, attempt]);

  return (
    <div className="relative bg-black text-white">
      <video
        ref={ref}
        className="block aspect-video max-h-[75dvh] w-full object-contain"
        poster={poster}
        playsInline
        controls
        muted={intro}
        onEnded={onClose}
        aria-label="Black Whole Multiverse"
      />
      {usingHD && !failed && (
        <span
          className="absolute left-3 top-3 rounded-md bg-black/75 px-2 py-1 text-xs"
          role="status"
        >
          Playing in HD
        </span>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-content-center gap-3 bg-black/85 text-center">
          <p role="alert">The film couldn’t load.</p>
          <button
            type="button"
            className="mx-auto rounded-full border px-4 py-2"
            onClick={() => {
              wasPlaying.current = true;
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

export function FirstVisitFilm() {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
    if (rememberVisit()) setOpen(true);
  }, []);
  useEffect(() => {
    if (!open || !dialog.current) return;
    const el = dialog.current;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, [open]);
  if (!open) return null;
  const dismiss = () => setOpen(false);
  return (
    <dialog
      ref={dialog}
      aria-label="Welcome to Black Whole"
      onCancel={dismiss}
      className="fixed inset-0 m-auto w-[min(100%,1160px)] max-w-full overflow-hidden rounded-2xl border border-white/15 bg-black p-0 text-white shadow-2xl backdrop:bg-black/95"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <span className="flex items-center gap-3 text-sm font-semibold">
          <img src="/brand-icon.svg" alt="" width="28" height="28" />
          Black Whole
        </span>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-black hover:bg-zinc-200"
        >
          Skip intro <SkipForward size={15} />
        </button>
      </div>
      {window.matchMedia("(prefers-reduced-motion: reduce)").matches ? (
        <FilmCover intro onClose={dismiss} />
      ) : (
        <Player quality="hd" intro onClose={dismiss} />
      )}
    </dialog>
  );
}

function FilmCover({ intro, onClose }: { intro?: boolean; onClose?: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [quality, setQuality] = useState<Quality>(intro ? "hd" : "uhd");
  return (
    <>
      {playing ? (
        <Player quality={quality} intro={intro} onClose={onClose} />
      ) : (
        <button
          type="button"
          aria-label="Play Black Whole Multiverse"
          style={{ "--button-radius": "0px" } as React.CSSProperties}
          onClick={() => setPlaying(true)}
          className="group relative grid aspect-video max-h-[75dvh] w-full place-items-center overflow-hidden bg-black"
        >
          <img
            src={poster}
            width="1280"
            height="720"
            alt=""
            className="absolute inset-0 h-full w-full object-contain opacity-80"
          />
          <span className="relative grid size-16 place-items-center rounded-full bg-white text-black shadow-xl motion-safe:transition-transform motion-safe:group-hover:scale-110">
            <Play fill="currentColor" size={24} />
          </span>
        </button>
      )}
      {!intro && (
        <figcaption className="flex flex-wrap items-center justify-between gap-3 bg-zinc-950 px-5 py-4 text-white">
          <span className="text-sm font-semibold">
            Black Whole Multiverse{" "}
            <span className="ml-2 text-xs font-normal text-zinc-400">1:26</span>
          </span>
          <select
            aria-label="Video quality"
            className="rounded-lg border border-white/20 bg-zinc-900 px-3 py-2 text-xs"
            value={quality}
            onChange={(e) => setQuality(e.target.value as Quality)}
          >
            <option value="uhd">4K · Upscaled</option>
            <option value="hd">720p · HD</option>
          </select>
        </figcaption>
      )}
    </>
  );
}

export function DocsFilm() {
  return (
    <figure className="mb-8 overflow-hidden rounded-2xl border border-border bg-black">
      <FilmCover />
    </figure>
  );
}
