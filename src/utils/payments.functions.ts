import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { gatewayFetch } from "@/lib/paddle.server";

const input = z.object({
  priceId: z.string().min(1).max(80).regex(/^[a-z0-9_]+$/),
  environment: z.enum(["sandbox", "live"]),
});

/** Turns one of our own price names (e.g. "pro_monthly") into the provider's id. */
export const resolvePaddlePrice = createServerFn({ method: "GET" })
  .inputValidator((data) => input.parse(data))
  .handler(async ({ data }) => {
    const response = await gatewayFetch(
      data.environment,
      `/prices?external_id=${encodeURIComponent(data.priceId)}`,
    );
    const result = (await response.json()) as { data?: { id: string }[] };
    const first = result.data?.[0];
    if (!first) throw new Error("Price not found");
    return first.id;
  });
