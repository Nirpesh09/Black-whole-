// App-side re-export of the pure payment-webhook verification logic.
//
// The implementation lives in supabase/functions/stripe-webhook/payment-verify.ts
// (a dependency-free module the Deno edge function can import relatively).
// This file exists so TanStack server routes and Vitest tests import it
// through the usual @/lib path. Do not add logic here — edit the
// implementation file, never only this re-export.
export * from "../../supabase/functions/stripe-webhook/payment-verify";
