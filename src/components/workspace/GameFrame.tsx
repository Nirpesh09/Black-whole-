import { useState, useEffect, type Ref } from "react";
import { gameDocument } from "@/lib/game-document";

export function GameFrame({
  html,
  title,
  frame,
  className,
}: {
  html: string;
  title: string;
  frame?: Ref<HTMLIFrameElement>;
  className: string;
}) {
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
      ref={frame}
      title={title}
      srcDoc={doc.html}
      sandbox="allow-scripts allow-pointer-lock"
      className={className}
    />
  );
}
