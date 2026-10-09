import { useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useLocation } from "@tanstack/react-router";
import { getSiteGateConfig, verifySiteVisitor } from "@/lib/site-gate.functions";

const KEY = "bh.site-gate.v1";
const TTL = 12 * 60 * 60 * 1000;
const BOT = /bot|crawl|spider|slurp|lighthouse|facebookexternalhit|preview/i;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: { sitekey: string; callback: (t: string) => void; theme?: string }) => string;
      reset: (id?: string) => void;
    };
  }
}

type State = "checking" | "challenge" | "blocked" | "open";

export function SiteGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const [message, setMessage] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const cfg = useServerFn(getSiteGateConfig);
  const verify = useServerFn(verifySiteVisitor);

  useEffect(() => {
    if (BOT.test(navigator.userAgent)) return setState("open");
    const passed = Number(localStorage.getItem(KEY) ?? 0);
    if (passed && Date.now() - passed < TTL) return setState("open");

    const submit = async (token: string) => {
      setState("checking");
      const r = await verify({ data: { token } }).catch(() => ({
        ok: false as const,
        reason: "challenge" as const,
        message: "Could not verify right now. Reload to try again.",
      }));
      if (r.ok) {
        localStorage.setItem(KEY, String(Date.now()));
        setState("open");
      } else {
        setMessage(r.message);
        setState("blocked");
      }
    };

    cfg()
      .then(({ siteKey }) => {
        if (!siteKey) return submit(""); // network check only until keys are added
        setState("challenge");
        let rendered = false;
        const fail = (code: string) => {
          setMessage(
            code === "110200"
              ? "Cloudflare check isn't allowed on this address yet (domain not added to the Turnstile widget)."
              : `The Cloudflare check couldn't load (code ${code}). Reload to try again.`,
          );
          setState("blocked");
        };
        const mount = () => {
          if (rendered || !box.current || !window.turnstile) return;
          rendered = true;
          try {
            window.turnstile.render(box.current, {
              sitekey: siteKey,
              theme: "auto",
              callback: submit,
              "error-callback": (code: string) => fail(String(code)),
              "expired-callback": () => window.turnstile?.reset(),
            } as never);
          } catch {
            fail("render");
          }
        };
        (window as unknown as Record<string, unknown>).__bhTurnstileReady = mount;
        if (window.turnstile) return mount();
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__bhTurnstileReady";
        s.async = true;
        s.onerror = () => fail("script");
        document.head.appendChild(s);
        setTimeout(() => !rendered && fail("timeout"), 15000);
      })
      .catch(() => submit(""));
  }, [cfg, verify]);

  const pathname = useLocation({ select: (l) => l.pathname });
  // Published community sites (/p/...) are public content, often shown in sandboxed showcase iframes.
  const exempt = pathname.startsWith("/p/");
  return (
    <>
      {children}
      {!exempt && state !== "open" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Security check"
          className="fixed inset-0 z-[9999] grid place-items-center bg-background/95 px-6 backdrop-blur-xl"
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-2xl">
            <h1 className="font-display text-xl font-semibold text-foreground">
              {state === "blocked" ? "Access blocked" : "Checking your connection"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {state === "blocked"
                ? message
                : "Black Hole verifies every visitor to keep the site safe. This takes a moment."}
            </p>
            <div ref={box} className="mt-6 flex min-h-[65px] justify-center" />
            {state === "checking" && (
              <div className="mx-auto mt-2 h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
            )}
            {state === "blocked" && (
              <button
                onClick={() => location.reload()}
                className="mt-4 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
              >
                Try again
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
