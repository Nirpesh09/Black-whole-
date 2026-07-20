/**
 * WebSocket polyfill for Node.js < 22.
 * Must be imported at the very top of the server entry so Supabase Realtime
 * never hits "Node.js 20 detected without native WebSocket support".
 */
if (typeof globalThis.WebSocket === "undefined") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
    const ws = require("ws");
    // ws v8+ exports the constructor directly; handle both CJS shapes.
    const WS: typeof WebSocket = ws?.default ?? ws;
    if (typeof WS === "function") {
      // @ts-expect-error — extending globalThis with a non-standard key
      globalThis.WebSocket = WS;
    }
  } catch {
    // ws package not available — realtime will fall back to long-polling
  }
}
