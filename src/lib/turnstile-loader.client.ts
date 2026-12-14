const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let sharedLoad: Promise<void> | undefined;

/** Both the site gate and sign-in widget use the same provider script and readiness barrier. */
export function loadTurnstile(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (sharedLoad) return sharedLoad;

  sharedLoad = new Promise<void>((resolve, reject) => {
    const previous = [...document.scripts].find((script) =>
      script.src.startsWith(TURNSTILE_SCRIPT),
    );
    const script = previous ?? document.createElement("script");
    let ended = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      script.removeEventListener("load", signalReady);
      script.removeEventListener("error", fail);
    };
    const complete = () => {
      if (ended) return;
      ended = true;
      cleanup();
      resolve();
    };
    const fail = () => {
      if (ended) return;
      ended = true;
      cleanup();
      if (!previous) script.remove();
      reject(new Error("Turnstile script did not become ready"));
    };
    const signalReady = () => {
      const api = window.turnstile as
        (typeof window.turnstile & { ready?: (cb: () => void) => void }) | undefined;
      if (!api || typeof api.render !== "function") return;
      if (typeof api.ready === "function") {
        api.ready(complete);
      } else {
        complete();
      }
    };
    const timer = window.setTimeout(fail, 15_000);

    script.addEventListener("load", signalReady, { once: true });
    script.addEventListener("error", fail, { once: true });
    if (window.turnstile) {
      signalReady();
    } else if (!previous) {
      script.src = TURNSTILE_SCRIPT;
      script.async = true;
      script.defer = true;
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    sharedLoad = undefined;
    throw error;
  });
  return sharedLoad;
}
