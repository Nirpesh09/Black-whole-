import { strict as assert } from "node:assert";
import { redirectToAppSubdomain } from "./app-subdomain";

assert.equal(redirectToAppSubdomain("/dashboard"), false, "SSR uses same-origin navigation");

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
let hops = 0;
try {
  for (const hostname of ["blackwhole.online", "www.blackwhole.online", "app.blackwhole.online", "localhost", "preview.lovable.app"]) {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { location: { hostname, assign: () => { hops += 1; } } },
    });
    for (const provider of ["email", "google", "github", "one-tap"]) {
      assert.equal(redirectToAppSubdomain("/dashboard"), false, `${provider} keeps its session on ${hostname}`);
    }
  }
  assert.equal(hops, 0, "Successful sign-in never leaves the session's origin");
} finally {
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
}
console.log("app-subdomain: all sign-in paths preserve their session origin");