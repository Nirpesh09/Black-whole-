import { useSyncExternalStore } from "react";

const key = "bw.reduceEffects";
const query = "(prefers-reduced-motion: reduce)";
let quiet = false;
function reduced() {
  return quiet || window.matchMedia(query).matches;
}
function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  const sync = () => {
    try {
      quiet = localStorage.getItem(key) === "1";
    } catch {
      // Keep the in-memory preference when browser storage is disabled.
    }
    notify();
  };
  sync();
  media.addEventListener("change", notify);
  window.addEventListener("storage", sync);
  window.addEventListener(key, notify);
  return () => {
    media.removeEventListener("change", notify);
    window.removeEventListener("storage", sync);
    window.removeEventListener(key, notify);
  };
}

export function useQuietEffects() {
  return useSyncExternalStore(subscribe, reduced, () => false);
}

export function setQuietEffects(value: boolean) {
  quiet = value;
  try {
    localStorage.setItem(key, quiet ? "1" : "0");
  } catch {
    /* session only */
  }
  window.dispatchEvent(new Event(key));
}
export function systemQuiet() {
  return typeof window !== "undefined" && window.matchMedia(query).matches;
}
