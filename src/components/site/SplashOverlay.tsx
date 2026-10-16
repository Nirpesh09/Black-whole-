// One-time site splash overlay. Shows the admin-published banner + headline +
// description to every visitor exactly once per splash — sign-in not required.
// "Seen" is tracked per browser in localStorage keyed by the splash id, so a
// brand-new splash shows once again, and a splash never repeats for the same
// visitor.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSplash, type SiteSplash } from "@/lib/splash.functions";

const SEEN_KEY = "bw_splash_seen";

export function SplashOverlay() {
  const fetchSplash = useServerFn(getSplash);
  const { data } = useQuery({
    queryKey: ["siteSplash"],
    queryFn: () => fetchSplash(),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const splash = data?.splash as SiteSplash | null | undefined;
  const [visible, setVisible] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const markedRef = useRef<string | null>(null);

  // Decide once per fetched splash whether it should appear.
  useEffect(() => {
    if (!splash?.id || !splash.imageUrl || !splash.title) return;
    try {
      const seen = localStorage.getItem(SEEN_KEY);
      if (seen === splash.id) return;
    } catch {
      /* private mode — still show once this visit */
    }
    setVisible(true);
    setRemaining(splash.durationSeconds ?? 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splash?.id, splash?.imageUrl, splash?.title]);

  const dismiss = () => {
    setVisible(false);
    if (splash?.id) {
      markedRef.current = splash.id;
      try {
        localStorage.setItem(SEEN_KEY, splash.id);
      } catch {
        /* best effort */
      }
    }
  };

  // Auto-dismiss countdown.
  useEffect(() => {
    if (!visible || !splash) return;
    const start = Date.now();
    const total = (splash.durationSeconds ?? 8) * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, total - (Date.now() - start));
      setRemaining(Math.ceil(left / 1000));
      if (left <= 0) {
        clearInterval(timer);
        dismiss();
      }
    }, 100);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, splash?.id]);

  if (!visible || !splash) return null;

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center px-4 py-8"
      style={{
        background: "rgba(4, 6, 14, 0.82)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={splash.title}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e18]/95 shadow-2xl"
        style={{ boxShadow: "0 30px 80px rgba(0,0,0,0.6)" }}
      >
        {/* Banner */}
        <img
          src={splash.imageUrl}
          alt={splash.title}
          className="max-h-[52vh] w-full object-cover"
          draggable={false}
        />
        {/* Headline + description */}
        <div className="px-6 pb-6 pt-4">
          <h2 className="text-xl font-bold tracking-tight text-white">{splash.title}</h2>
          {splash.description ? (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-white/70">
              {splash.description}
            </p>
          ) : null}
          <div className="mt-5 flex items-center gap-4">
            <button
              onClick={dismiss}
              className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black transition hover:bg-white/85 active:scale-95"
            >
              Continue
            </button>
            <span className="text-xs text-white/50">Closing in {remaining}s…</span>
          </div>
        </div>
        {/* Duration progress bar */}
        <div className="h-1 w-full bg-white/10">
          <div
            className="h-full bg-white/80"
            style={{
              width: `${Math.round(((splash.durationSeconds ? splash.durationSeconds * 1000 - remaining * 1000 : 0) / Math.max(1, splash.durationSeconds * 1000)) * 100)}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
