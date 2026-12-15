const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let sharedLoad: Promise<void> | undefined;

/**
 * Both the site gate and sign-in widget use the same provider script and
 * readiness barrier.
 *
 * Readiness means `window.turnstile.render` exists — nothing more. Do NOT
 * gate on `turnstile.ready()`: Cloudflare's api.js throws from ready()
 * ("Remove async/defer from the Turnstile api.js script tag before using
 * turnstile.ready()") whenever the script tag carries async/defer, which a
 * dynamically inserted script always effectively does. The previous loader
 * called ready() from the script load handler, so the throw swallowed the
 * resolution, this promise only ever rejected on the 15s timer, render()
 * was never called, and the security box never appeared in any browser —
 * while sign-in kept failing closed server-side. The pre-shared-loader
 * code resolved on the script's onload and worked; this restores that,
 * plus a poll for the races onload alone misses (script already loaded
 * before we attached, or a previous tag still in flight).
 */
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
      window.clearInterval(poll);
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
      if (typeof window.turnstile?.render === "function") complete();
    };
    const timer = window.setTimeout(fail, 15_000);
    // The load event can be missed entirely (previous tag finished before
    // we attached, or the API object appears after load). Poll for the
    // render function until the deadline instead of trusting one event.
    const poll = window.setInterval(signalReady, 100);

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
