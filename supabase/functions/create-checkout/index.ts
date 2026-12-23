// Legacy Stripe checkout is deliberately closed. Current Card/UPI checkout
// uses the central payment-readiness gate and remains paused until verified.
// Never create a new charge on this older route while refund reconciliation
// and server-bound checkout state are missing. Do not deactivate the
// separate webhook: already-settled historical payments still need review.
const ALLOWED_ORIGINS = new Set([
  "https://blackwhole.online",
  "https://www.blackwhole.online",
  "https://app.blackwhole.online",
]);

Deno.serve((req) => {
  const origin = req.headers.get("origin") ?? "";
  const headers = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin)
      ? origin
      : "https://blackwhole.online",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers });
  return new Response(
    JSON.stringify({
      error: "Legacy checkout is paused while payments are verified.",
    }),
    { status: 503, headers },
  );
});
