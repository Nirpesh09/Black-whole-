// Model Lab: read the in-house training runs (public read, service-role write)
// and test whatever is serving right now through the branded endpoint.
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  const key = (process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"])!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export type ModelRun = {
  id: string;
  slug: string;
  name: string;
  params: number;
  steps: number;
  valLoss: number | null;
  valPerplexity: number | null;
  status: "running" | "done" | "failed";
  device: string | null;
  vocab: number | null;
  notes: string | null;
  history: Array<{ step: number; val_loss: number; train_loss?: number }>;
  samples: Array<{ prompt: string; completion: string }>;
  createdAt: string;
};

/**
 * Every run the lab knows about, newest first. A missing table (migration not
 * applied yet) is an empty list, never an error: the page must always open.
 */
export const getModelRuns = createServerFn({ method: "GET" }).handler(async () => {
  const supabase = publicClient();
  const { data, error } = await supabase
    .from("model_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error || !data) return { runs: [] as ModelRun[], tableReady: false };
  const runs = (data as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    params: Number(row.params ?? 0),
    steps: Number(row.steps ?? 0),
    valLoss: row.val_loss == null ? null : Number(row.val_loss),
    valPerplexity: row.val_perplexity == null ? null : Number(row.val_perplexity),
    status: (row.status as ModelRun["status"]) ?? "done",
    device: (row.device as string | null) ?? null,
    vocab: row.vocab == null ? null : Number(row.vocab),
    notes: (row.notes as string | null) ?? null,
    history: Array.isArray(row.history)
      ? (row.history as ModelRun["history"]).map((h) => ({
          step: Number(h.step),
          val_loss: Number(h.val_loss),
          train_loss: h.train_loss == null ? undefined : Number(h.train_loss),
        }))
      : [],
    samples: Array.isArray(row.samples) ? (row.samples as ModelRun["samples"]) : [],
    createdAt: String(row.created_at),
  }));
  return { runs, tableReady: true };
});
