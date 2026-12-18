import { INTEGRATIONS } from "@/lib/integration-catalog";
import type { ConnectionSnapshot } from "@/lib/agent-connectors.functions";

// A tab may close without a focus event (especially on mobile). This is
// only a wake-up signal. No configuration or credential crosses tabs.
export function setupChannel(projectId: string) {
  try {
    return new BroadcastChannel("bw-setup:" + projectId);
  } catch {
    return null;
  }
}

// Only gate actionable requests. Questions and local prototypes don't need credentials.
export function requestedServices(text: string) {
  const request = text.trim().toLowerCase();
  if (
    /^(what|how|why|when|is|does|explain|compare|describe)\b/.test(request) ||
    /\b(mock|mockup|fake|demo only|prototype|ui only|no integration|without|don't|do not|remove|disconnect)\b/.test(
      request,
    )
  )
    return [];
  if (
    !/\b(add|connect|set up|sync|save|use|using|integrate|wire|import|push|send|enable|build|create|store|accept|implement|link|deploy|via)\b/.test(
      request,
    )
  )
    return [];
  const ids = INTEGRATIONS.filter(({ name, id }) => {
    const term = name
      .toLowerCase()
      .split(" (")[0]
      .replace(/[^a-z0-9 ]/g, "\\$&");
    if (!new RegExp("\\b" + term + "\\b").test(request)) return false;
    if (
      id === "resend" &&
      !/\b(resend api|via resend|with resend|use resend|using resend|connect resend|integrate resend|resend for|resend\.com)\b/.test(
        request,
      )
    )
      return false;
    if (
      ["linear", "sanity", "amplitude", "x"].includes(id) &&
      !/\b(integrate|connect|sync|link|api|analytics)\b/.test(request)
    )
      return false;
    return true;
  }).map(({ id }) => id);
  if (
    !ids.some((id) =>
      ["resend", "sendgrid", "mailgun", "brevo", "mailchimp", "mailerlite", "klaviyo"].includes(id),
    ) &&
    /\bsend(?:ing)? (?:\w+ ){0,3}emails?\b|\bemail (?:sending|notifications|confirmations)\b/.test(
      request,
    ) &&
    !/\b(smtp|ses|gmail|outlook)\b/.test(request)
  )
    ids.push("resend");
  if (
    /\b(?:connect|use|set up|add|deploy (?:it )?to) render(?:\.com| hosting| api|$)/.test(request)
  )
    ids.push("render");
  return ids;
}

export function serviceConfigured(
  id: string,
  snapshot: ConnectionSnapshot,
  env?: { secretKeys: string[]; configs: { key: string; value: string }[] },
) {
  if (id === "supabase")
    return (
      !!env?.configs.some((c) => c.key === "SUPABASE_URL" && c.value.trim()) &&
      env.secretKeys.includes("SUPABASE_ANON_KEY")
    );
  if (id === "render") return !!env?.secretKeys.includes("RENDER_API_KEY");
  if (id === "github") return snapshot.github.connected;
  if (id === "stripe" || id === "notion" || id === "linear")
    return snapshot[id] || !!snapshot.integrations[id];
  return !!snapshot.integrations[id];
}
