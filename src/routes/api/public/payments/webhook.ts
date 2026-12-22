import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhook } from "@/lib/paddle.server";
import { processPaymentEvent } from "@/lib/paddle-billing.server";

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: { handlers: {
    POST: async ({ request }) => {
      const env = new URL(request.url).searchParams.get("env");
      if (env !== "sandbox" && env !== "live") return new Response("Invalid environment", { status: 400 });
      let event;
      try { event = await verifyWebhook(request, env); }
      catch { return new Response("Invalid signature", { status: 401 }); }
      try {
        await processPaymentEvent(event, env);
        return Response.json({ received: true });
      } catch (error) {
        console.error("[payments] Event processing failed", error instanceof Error ? error.message : "unknown");
        return new Response("Payment processing unavailable", { status: 503 });
      }
    },
  } },
});
