import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { safeReturnPath } from "./bot-gate-shared";

export const botTelemetrySchema = z.object({
  msSinceLoad: z.number().min(0).max(3_600_000),
  pointerMoves: z.number().int().min(0).max(100_000),
  pointerDowns: z.number().int().min(0).max(10_000),
  keyDowns: z.number().int().min(0).max(100_000),
  touches: z.number().int().min(0).max(10_000),
  scrolls: z.number().int().min(0).max(100_000),
  webdriver: z.boolean(),
  languageCount: z.number().int().min(0).max(50),
  honeypotFilled: z.boolean(),
});

/**
 * Invisible assessment: the auth page sends interaction telemetry, the
 * backend scores it and (low risk) sets a signed clearance cookie.
 * Normal users see nothing; flagged traffic is told to visit /verify.
 */
export const assessBotRiskFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ telemetry: botTelemetrySchema.nullable() }).parse(d),
  )
  .handler(async ({ data }) => {
    const gate = await import("./bot-gate.server");
    const verdict = await gate.assessBotRisk(data.telemetry);
    return { challenge: verdict.challenge, cleared: verdict.cleared };
  });

/** /verify page: checkbox token in, verified clearance + safe return out. */
export const completeBotChallengeFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        token: z.string().max(4096),
        returnTo: z.string().max(512).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const gate = await import("./bot-gate.server");
    const { ok } = await gate.completeBotChallenge(data.token);
    return { ok, returnTo: safeReturnPath(data.returnTo) };
  });
