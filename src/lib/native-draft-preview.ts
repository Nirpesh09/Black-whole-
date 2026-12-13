// Native Superagent drafts are a fallback only, never a replacement for the
// builder's working copy or an existing published site's file set.
export function canUseNativeDraftFiles(
  project: { published: boolean | null; preview_html: string | null } | null,
  hasBuilderFiles: boolean,
): boolean {
  return Boolean(project?.published === false && !project.preview_html && !hasBuilderFiles);
}

// Keep generated sites isolated even when someone opens a draft URL directly.
// previewResponseHeaders now sandboxes every preview response (2026-12-13),
// so this is a no-op for headers that already carry a sandbox directive —
// it stays as the guard for any caller building headers some other way,
// and must never stack a second sandbox directive onto the CSP.
export function isolateNativeDraftHeaders(headers: Record<string, string>): Record<string, string> {
  const csp = headers["content-security-policy"] ?? "";
  if (/(^|;)\s*sandbox(\s|;|$)/.test(csp)) return headers;
  const sandbox = "sandbox allow-scripts allow-forms allow-modals";
  return {
    ...headers,
    "content-security-policy": csp ? `${csp}; ${sandbox}` : sandbox,
  };
}
