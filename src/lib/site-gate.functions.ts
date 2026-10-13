import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const getSiteGateConfig = createServerFn({ method: "GET" }).handler(async () => {
  const gate = await import("./site-gate.server");
  return gate.getSiteGateConfig();
});

export const hasVerifiedSession = createServerFn({ method: "GET" }).handler(async () => {
  const gate = await import("./site-gate.server");
  return gate.hasVerifiedSession();
});

export const verifySiteVisitor = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => z.object({ token: z.string().max(4096) }).parse(d))
  .handler(async ({ data }) => {
    const gate = await import("./site-gate.server");
    return gate.verifySiteVisitor(data);
  });

export const grantLimitedAccess = createServerFn({ method: "POST" }).handler(async () => {
  const gate = await import("./site-gate.server");
  return gate.grantLimitedAccess();
});
