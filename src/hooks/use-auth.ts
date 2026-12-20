import { useSyncExternalStore } from "react";
import { browserSnapshot, serverSnapshot, subscribeSession } from "@/lib/browser-session";

export function useAuth() {
  const state = useSyncExternalStore(subscribeSession, browserSnapshot, serverSnapshot);
  return { ...state, user: state.session?.user ?? null };
}
