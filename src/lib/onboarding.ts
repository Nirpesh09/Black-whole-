import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const onboardingKey = (id: string) => ["onboarding", id] as const;

export function onboardingComplete(client: QueryClient, id: string) {
  return client.fetchQuery({
    queryKey: onboardingKey(id),
    // Recheck unfinished profiles on a later visit. The redirect itself
    // reuses the first response, and a successful save updates this entry.
    staleTime: (query) => (query.state.data === true ? Infinity : 5000),
    retry: false,
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(abort, 10000);
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("onboarding_completed_at")
          .eq("id", id)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (error) throw new Error("Could not check your profile.");
        return !!data?.onboarding_completed_at;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
      }
    },
  });
}

export async function recordOnboarding(client: QueryClient, id: string) {
  const queryKey = onboardingKey(id);
  await client.cancelQueries({ queryKey });
  client.setQueryData(queryKey, true);
  void client.invalidateQueries({ queryKey: ["me"] });
}
