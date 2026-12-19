import {
  injectPreviewErrorBridge,
  normalizePreviewError,
  isBreakingError,
  PREVIEW_ERROR_MESSAGE,
} from "@/lib/preview-error-bridge";
import { useRef, useState, useEffect, type Ref } from "react";
import { gameDocument } from "@/lib/game-document";

export function GameFrame({
  html,
  title,
  frame,
  onError,
  onReady,
  className,
}: {
  html: string;
  title: string;
  onReady?: (loaded: boolean) => void;
  onError?: (message: string) => void;
  frame?: Ref<HTMLIFrameElement>;
  className: string;
}) {
  const player = useRef<HTMLIFrameElement | null>(null);
  useEffect(() => {
    if (!onError) return;
    function handle(event: MessageEvent) {
      if (
        !player.current ||
        event.origin !== "null" ||
        event.source !== player.current.contentWindow ||
        event.data?.type !== PREVIEW_ERROR_MESSAGE
      )
        return;
      const error = normalizePreviewError(event.data.error);
      if (error && isBreakingError(error)) onError?.(error.message.slice(0, 320));
    }
    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
  }, [onError]);
  const [doc, setDoc] = useState<{ source: string; html?: string }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    gameDocument(html).then(
      (result) => {
        if (alive) setDoc({ source: html, html: result });
      },
      () => {
        if (alive) setDoc({ source: html });
      },
    );
    return () => {
      alive = false;
    };
  }, [html, retry]);
  if (doc?.source !== html)
    return (
      <p role="status" className="p-5">
        Preparing game…
      </p>
    );
  if (!doc.html)
    return (
      <div role="alert" className="p-5">
        The game engine could not load.{" "}
        <button
          className="underline"
          onClick={() => {
            setDoc(undefined);
            setRetry((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  return (
    <iframe
      ref={(el) => {
        player.current = el;
        if (typeof frame === "function") return frame(el);
        if (frame) frame.current = el;
      }}
      onLoad={() => onReady?.(true)}
      title={title}
      srcDoc={onError ? injectPreviewErrorBridge(doc.html) : doc.html}
      sandbox="allow-scripts allow-pointer-lock"
      className={className}
    />
  );
}
