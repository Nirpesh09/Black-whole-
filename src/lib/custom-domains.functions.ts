import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const projectInput = z.object({ projectId: z.string().uuid() });

export const getCustomDomainStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectInput.parse(d))
  .handler(async ({ data, context }) => {
    const { getDomainStatus } = await import("./custom-domains.server");
    return getDomainStatus(data.projectId, context.userId);
  });

export const connectCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string; domain: string }) =>
    projectInput.extend({ domain: z.string().min(3).max(253) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { connectDomain } = await import("./custom-domains.server");
    return connectDomain(data.projectId, context.userId, data.domain);
  });

export const disconnectCustomDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { projectId: string }) => projectInput.parse(d))
  .handler(async ({ data, context }) => {
    const { disconnectDomain } = await import("./custom-domains.server");
    return disconnectDomain(data.projectId, context.userId);
  });
