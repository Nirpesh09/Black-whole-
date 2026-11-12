/**
 * OS Builder mode — pure module: no React, no server imports, safe on
 * server and client. Mirrors game-mode.ts: the dashboard, the workspace,
 * the OS viewer and build-chat all agree on what "an OS build" is.
 *
 * Interpretation (stated in the docs so the user can correct it in one
 * word): "NUS" in the order is read as Windows — the other OS he named
 * next to Android. An OS build is picked from the prompt bar's OS option;
 * the kind (Windows desktop vs Android phone) comes from the prompt when
 * it names one, otherwise from the OS kind switch (default Windows).
 */
export type OsKind = "windows" | "android";

export const OS_KINDS: { id: OsKind; short: string; label: string; hint: string }[] = [
  {
    id: "windows",
    short: "Windows",
    label: "Windows desktop OS",
    hint: "A desktop operating system: taskbar, Start menu, windows, File Explorer",
  },
  {
    id: "android",
    short: "Android",
    label: "Android phone OS",
    hint: "A phone operating system: lock screen, home screen, app drawer, status bar",
  },
];

/** The marker line the dashboard prepends to an OS build's stored prompt. */
export const OS_BUILD_MARKER = "Build type: Operating system";

const ANDROID = /\b(android|android os|phone os|mobile os|smartphone os)\b/i;
const WINDOWS = /\b(windows|windows 11|win ?11|desktop os|pc os)\b/i;

/**
 * The OS kind named in the text, or null when it names neither. Android
 * is checked first: a prompt naming Android never also names Windows.
 */
export function detectOsKind(text: string): OsKind | null {
  const t = text ?? "";
  if (ANDROID.test(t)) return "android";
  if (WINDOWS.test(t)) return "windows";
  return null;
}

/** True when the stored project prompt is an OS build. */
export function isOsBuild(prompt: string): boolean {
  const p = prompt ?? "";
  if (p.includes(OS_BUILD_MARKER)) return true;
  // Fallback for a prompt typed freehand without the marker.
  return /\b(build|make|create|design)\b[^.\n]{0,60}\b(operating system|my own os|an?\s+os\b)\b/i.test(p);
}

/**
 * The brief line the dashboard prepends to an OS build's prompt — the
 * same pattern as BUILD_TYPE_BRIEF for web/mobile/landing. The full OS
 * spec is injected server-side by build-chat; this line is only the
 * marker + kind so every later run in the project stays an OS run.
 */
export function osBrief(kind: OsKind, body: string): string {
  const kindLine =
    kind === "android"
      ? "Operating system kind: Android phone — a phone OS shown in a phone frame."
      : "Operating system kind: Windows desktop — a desktop OS shown in a desktop window.";
  return `${OS_BUILD_MARKER} (${kind === "android" ? "Android" : "Windows"}).\n${kindLine}\n\nRequest: ${body}`;
}
