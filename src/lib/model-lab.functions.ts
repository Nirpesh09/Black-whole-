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

/** Real runs trained in the sandbox, shown while the table is still empty. */
const FALLBACK_RUNS: ModelRun[] = [
 {
  "slug": "bw-colab-26m",
  "name": "bw-colab 26M",
  "params": 25552896,
  "steps": 6000,
  "valLoss": null,
  "valPerplexity": null,
  "status": "running",
  "device": "Tesla T4 (Colab)",
  "vocab": 197,
  "notes": "Free Colab T4, 6000 steps, checkpoints to Drive every 50.",
  "history": [],
  "samples": [],
  "id": "fallback-bw-colab-26m",
  "createdAt": "2026-11-08T05:00:00Z"
 },
 {
  "slug": "bw-cpu-32m",
  "name": "bw-cpu 32M",
  "params": 32000000,
  "steps": 700,
  "valLoss": 2.6646,
  "valPerplexity": null,
  "status": "running",
  "device": "cpu (1 core)",
  "vocab": 197,
  "notes": "Local continuation run, resumes from checkpoint.",
  "history": [
   {
    "step": 1,
    "val_loss": 4.565,
    "train_loss": 5.4175
   },
   {
    "step": 50,
    "val_loss": 3.2523,
    "train_loss": 3.1221
   },
   {
    "step": 100,
    "val_loss": 2.9115,
    "train_loss": 2.7566
   },
   {
    "step": 150,
    "val_loss": 2.8063,
    "train_loss": 2.761
   },
   {
    "step": 200,
    "val_loss": 2.6646,
    "train_loss": 2.4145
   }
  ],
  "samples": [],
  "id": "fallback-bw-cpu-32m",
  "createdAt": "2026-11-08T05:00:00Z"
 },
 {
  "slug": "bw-6m",
  "name": "bw 6M",
  "params": 4822272,
  "steps": 1400,
  "valLoss": 1.4493,
  "valPerplexity": 4.26,
  "status": "done",
  "device": "cpu (1 core)",
  "vocab": 197,
  "notes": "Trained from scratch on the repo corpus, 3M chars.",
  "history": [
   {
    "step": 1,
    "val_loss": 5.009,
    "train_loss": 5.2113
   },
   {
    "step": 50,
    "val_loss": 3.8613,
    "train_loss": 3.7205
   },
   {
    "step": 100,
    "val_loss": 3.2871,
    "train_loss": 3.2656
   },
   {
    "step": 150,
    "val_loss": 2.9585,
    "train_loss": 2.7151
   },
   {
    "step": 200,
    "val_loss": 2.8307,
    "train_loss": 2.4667
   },
   {
    "step": 250,
    "val_loss": 2.7734,
    "train_loss": 2.4597
   },
   {
    "step": 300,
    "val_loss": 2.6388,
    "train_loss": 2.4711
   },
   {
    "step": 350,
    "val_loss": 2.5845,
    "train_loss": 2.2959
   },
   {
    "step": 400,
    "val_loss": 2.4281,
    "train_loss": 2.1595
   },
   {
    "step": 450,
    "val_loss": 2.2814,
    "train_loss": 2.0114
   },
   {
    "step": 500,
    "val_loss": 2.1725,
    "train_loss": 1.8926
   },
   {
    "step": 550,
    "val_loss": 2.0583,
    "train_loss": 1.9255
   },
   {
    "step": 600,
    "val_loss": 1.9872,
    "train_loss": 1.9385
   },
   {
    "step": 650,
    "val_loss": 1.9136,
    "train_loss": 1.5702
   },
   {
    "step": 700,
    "val_loss": 1.8695,
    "train_loss": 1.4725
   },
   {
    "step": 750,
    "val_loss": 1.7288,
    "train_loss": 1.5408
   },
   {
    "step": 800,
    "val_loss": 1.6995,
    "train_loss": 1.4183
   },
   {
    "step": 850,
    "val_loss": 1.6947,
    "train_loss": 1.486
   },
   {
    "step": 900,
    "val_loss": 1.6787,
    "train_loss": 1.2894
   },
   {
    "step": 950,
    "val_loss": 1.592,
    "train_loss": 1.4074
   },
   {
    "step": 1000,
    "val_loss": 1.57,
    "train_loss": 1.3891
   },
   {
    "step": 1050,
    "val_loss": 1.4871,
    "train_loss": 1.3842
   },
   {
    "step": 1100,
    "val_loss": 1.4873,
    "train_loss": 1.169
   },
   {
    "step": 1150,
    "val_loss": 1.4187,
    "train_loss": 1.2457
   },
   {
    "step": 1200,
    "val_loss": 1.4052,
    "train_loss": 0.9967
   },
   {
    "step": 1250,
    "val_loss": 1.4264,
    "train_loss": 1.0165
   },
   {
    "step": 1300,
    "val_loss": 1.4543,
    "train_loss": 1.2128
   },
   {
    "step": 1350,
    "val_loss": 1.4079,
    "train_loss": 1.0775
   },
   {
    "step": 1400,
    "val_loss": 1.4493,
    "train_loss": 1.3609
   }
  ],
  "samples": [
   {
    "prompt": "export async function",
    "completion": " Secollback({\n      automation: \"${fleshoder}.\",\n      aname: \"Bright\",\n      });\n    },\n    projectId: { format_transparent: true, speeds, "
   },
   {
    "prompt": "// Build the",
    "completion": " brear and moves exted proves the neever.\n// URL the do the model server the card result dishout is data. */\nexport function Button(): nuvli"
   },
   {
    "prompt": "const router =",
    "completion": " useRef<HTMLDivElement>(null);\n  const [semail, setMessage] = useState(from \"admin\");\n\n  return (\n    <motion\n      data-slate={{\n      namp"
   },
   {
    "prompt": "SELECT * FROM",
    "completion": "LB ? 0;\n        gl.getDimenuBuildHeader();\n      if (!remove) return null;\n    }\n  };\n\n  return (\n    <motion.div\n      ref={ref}\n      clas"
   }
  ],
  "id": "fallback-bw-6m",
  "createdAt": "2026-11-08T05:00:00Z"
 }
];

/**
 * Every run the lab knows about, newest first. A missing table (migration not
 * applied yet) is an empty list, never an error: the page must always open.
 */
export const getModelRuns = createServerFn({ method: "GET" }).handler(async () => {
  // model_runs is a lab-only table, so the generated Database types do not know
  // it. The query is cast rather than regenerating every type in the app.
  const supabase = publicClient() as unknown as {
    from: (table: string) => {
      select: (cols: string) => {
        order: (col: string, opts: { ascending: boolean }) => {
          limit: (n: number) => Promise<{ data: unknown[] | null; error: unknown }>;
        };
      };
    };
  };
  const { data, error } = await supabase
    .from("model_runs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error || !data) return { runs: FALLBACK_RUNS, tableReady: false };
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
  return { runs: runs.length ? runs : FALLBACK_RUNS, tableReady: true };
});
