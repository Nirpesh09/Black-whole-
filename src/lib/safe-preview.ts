/**
 * Renders a project's generated site inside a sandboxed iframe for preview
 * thumbnails. The HTML is produced by a model, so it is treated as hostile:
 * it is passed through the allowlist sanitizer in ./html-sanitize (scripts,
 * iframes, objects, embeds, forms, event handlers and javascript:/data:
 * URLs are stripped) before it ever reaches a `srcDoc`, and the iframe
 * itself is `sandbox=""` (no scripts, no same-origin).
 *
 * The sanitizer runs with `allowStyle: true` because generated sites carry
 * their look in <style> blocks and classes; style content is still scanned
 * for `expression(`/`javascript:` and dropped whole when found.
 *
 * Both the studio dashboard and the projects grid thumbnail through this, so
 * the scrubbing rules live in exactly one place.
 */

import { sanitizeHtml } from "./html-sanitize";

const NEUTRAL_PREVIEW = `<style>html,body{height:100%;margin:0;background:#080b0e}</style>`;

export function safePreview(html?: string | null): string {
  if (!html) return NEUTRAL_PREVIEW;
  return sanitizeHtml(html, { allowStyle: true });
}

/** Projects arrive with a prompt and often no title; derive a readable one. */
export function projectTitle(project: { name?: string | null; prompt?: string | null }): string {
  if (project.name && project.name !== "New Project") return project.name;
  const words = (project.prompt ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "Untitled project";
  const short = words.slice(0, 6).join(" ");
  return words.length > 6 ? `${short}…` : short;
}

/** "4m ago" / "3d ago" — compact and stable across locales. */
export function relativeTime(iso?: string | null): string {
  if (!iso) return "Draft";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Draft";

  const diff = Date.now() - then;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
