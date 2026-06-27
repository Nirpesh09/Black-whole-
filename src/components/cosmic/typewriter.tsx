import { useEffect, useRef, useState } from "react";

/**
 * Typewriter — types a phrase, pauses, erases it, then moves to the next.
 * Loops forever through `phrases`.
 */
export function Typewriter({
  phrases,
  className,
  typeSpeed = 65,
  eraseSpeed = 35,
  holdTime = 1600,
}: {
  phrases: string[];
  className?: string;
  typeSpeed?: number;
  eraseSpeed?: number;
  holdTime?: number;
}) {
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const current = phrases[index % phrases.length] ?? "";

    if (!deleting && text === current) {
      timeout.current = setTimeout(() => setDeleting(true), holdTime);
      return () => {
        if (timeout.current) clearTimeout(timeout.current);
      };
    }

    if (deleting && text === "") {
      setDeleting(false);
      setIndex((i) => (i + 1) % phrases.length);
      return;
    }

    timeout.current = setTimeout(
      () => {
        setText((prev) =>
          deleting ? prev.slice(0, -1) : current.slice(0, prev.length + 1),
        );
      },
      deleting ? eraseSpeed : typeSpeed,
    );

    return () => {
      if (timeout.current) clearTimeout(timeout.current);
    };
  }, [text, deleting, index, phrases, typeSpeed, eraseSpeed, holdTime]);

  return (
    <span className={className} aria-live="polite">
      {text}
      <span className="ml-0.5 inline-block w-[2px] animate-pulse bg-current align-middle" style={{ height: "1em" }} />
    </span>
  );
}
