// Base44-style tool resilience for the project agent.
//
// WHY THIS EXISTS: the AI SDK validates every tool call against its zod schema
// BEFORE execute runs, and a failed validation THROWS (AI_InvalidToolInputError,
// "Invalid input for tool X: Type validation failed"). That error is fatal —
// the model never sees it, the step dies and the whole run goes to onError.
// This is the exact bug that killed real builds in production: one malformed
// `update_tasks` argument ended a healthy run mid-build.
//
// THE FIX (how durable agents behave): validation failures and tool crashes are
// NOT fatal — they are returned to the model as a normal tool result with the
// exact issues and an instruction to retry with corrected arguments. The model
// self-repairs in the same run, exactly like an agent that reads an error
// message and adjusts.
//
// HOW: for every tool we keep the ORIGINAL JSON schema (the model still sees
// the real, strict schema — no prompt degradation) but replace the runtime
// parse with a lenient pass-through, then do strict validation INSIDE execute:
//   - input invalid  -> structured repair result (issues listed, retry asked)
//   - execute throws -> error text as the tool result, retry asked
// The provider's view of the tool is byte-identical; only failure semantics
// change, from "crash the run" to "tell the model what to fix".

import { asSchema, jsonSchema, type ToolSet } from "ai";
import type { z } from "zod";

export type ToolRepair = {
  /** Tool that failed schema validation or crashed. */
  tool: string;
  /** Which stage failed. */
  kind: "validation" | "execution";
  /** Human-readable issue summary (zod issue messages or the thrown error). */
  issues: string[];
  /** Retry index within this run, so the UI can show "(retry 2)". */
  attempt: number;
};

type RepairableOptions = {
  /** Called every time a tool call was converted into a self-repair loop. */
  onRepair?: (repair: ToolRepair) => void;
};

type AnyTool = {
  inputSchema?: unknown;
  execute?: unknown;
  [key: string]: unknown;
};

/** Format zod issues into short, model-actionable strings. */
function formatIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 8).map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "(root)";
    return `${path}: ${issue.message}`;
  });
}

/**
 * Wrap every tool in a ToolSet so schema-validation failures and execute
 * crashes become recoverable tool results instead of fatal stream errors.
 * The JSON schema the provider sees is unchanged.
 */
export function makeToolsRepairable(tools: ToolSet, options: RepairableOptions = {}): ToolSet {
  const attempts = new Map<string, number>();

  const wrapped: Record<string, unknown> = {};
  for (const [name, rawTool] of Object.entries(tools)) {
    const original = rawTool as AnyTool;

    // Tools without an executable body pass through untouched (we cannot make
    // them recoverable, and nothing can crash inside them either).
    if (typeof original?.execute !== "function") {
      wrapped[name] = original;
      continue;
    }

    const strictSchema = original.inputSchema as z.ZodType<unknown> | undefined;
    const hasStrictParse =
      strictSchema != null &&
      typeof (strictSchema as unknown as { safeParse?: unknown }).safeParse === "function";

    // The exact JSON schema the provider receives today, with validation
    // deferred to execute so a bad call can be repaired instead of fatal.
    let providerSchema = original.inputSchema;
    try {
      if (hasStrictParse) {
        const converted = asSchema(strictSchema as never);
        providerSchema = jsonSchema(converted.jsonSchema as never, {
          validate: async (value: unknown) => ({ success: true as const, value: value as never }),
        });
      }
    } catch {
      // If conversion is ever impossible, keep the original schema. A crash
      // inside execute is still caught below and made recoverable.
      providerSchema = original.inputSchema;
    }

    const originalExecute = original.execute as (
      input: unknown,
      options: unknown,
    ) => Promise<unknown>;

    wrapped[name] = {
      ...original,
      inputSchema: providerSchema,
      execute: async (rawInput: unknown, execOptions: unknown) => {
        // 1. Strict validation first — the same contract the SDK enforced,
        //    but a failure is a message, not a crash.
        if (hasStrictParse) {
          const parsed = strictSchema!.safeParse(rawInput);
          if (!parsed.success) {
            const issues = formatIssues(parsed.error);
            const attempt = (attempts.get(name) ?? 0) + 1;
            attempts.set(name, attempt);
            options.onRepair?.({ tool: name, kind: "validation", issues, attempt });
            return {
              error: `Invalid arguments for ${name}. The call was rejected by argument validation.`,
              issues,
              fix: `Call ${name} again with arguments that fix every issue listed above. Keep the same overall intent — adjust the JSON, do not give up.`,
            };
          }
        }
        // 2. Run the tool; a thrown error is a result the model reads and
        //    repairs, never an exception that ends the run.
        try {
          return await originalExecute(rawInput, execOptions);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const attempt = (attempts.get(name) ?? 0) + 1;
          attempts.set(name, attempt);
          options.onRepair?.({ tool: name, kind: "execution", issues: [message], attempt });
          return {
            error: `${name} failed: ${message}`,
            fix: `Read the error, fix its cause, and call ${name} again with corrected arguments. If the same error repeats, continue the task by other means and say what failed.`,
          };
        }
      },
    };
  }
  return wrapped as unknown as ToolSet;
}
