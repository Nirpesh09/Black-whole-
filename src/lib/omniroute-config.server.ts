// Server-only configuration. No default external host or unrestricted auto route.
export const OMNIROUTE_MODEL_ID = "omniroute-normal";

export function isOmniRouteModel(model?: string | null): boolean {
  return model === OMNIROUTE_MODEL_ID;
}

type Env = Record<string, string | undefined>;

export function omniRouteOnly(env: Env): boolean {
  return env.NORMAL_AGENT_INFERENCE === "omniroute";
}

export function omniRouteConfig(env: Env) {
  const raw = env.OMNIROUTE_BASE_URL?.trim();
  const key = env.OMNIROUTE_GATEWAY_KEY?.trim();
  const model = env.OMNIROUTE_FREE_COMBO?.trim();
  if (!raw || !key || !model || model.toLowerCase() === "auto") {
    throw new Error(
      "Configure OmniRoute URL, gateway authentication, and an explicit free-only combo.",
    );
  }
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname.replace(/\/+$/, "") !== "/v1"
  ) {
    throw new Error("OmniRoute requires a trusted HTTPS /v1 endpoint (HTTP only on loopback).");
  }
  return { baseURL: url.toString().replace(/\/+$/, ""), key, model };
}
