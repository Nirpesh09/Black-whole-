// Native Superagent drafts are a fallback only, never a replacement for the
// builder's working copy or an existing published site's file set.
export function canUseNativeDraftFiles(
  project: { published: boolean | null; preview_html: string | null } | null,
  hasBuilderFiles: boolean,
): boolean {
  return Boolean(project?.published === false && !project.preview_html && !hasBuilderFiles);
}

// Keep generated sites isolated even when someone opens a draft URL directly.
export function isolateNativeDraftHeaders(headers: Record<string, string>): Record<string, string> {
  const sandbox = "sandbox allow-scripts allow-forms allow-modals";
  return {
    ...headers,
    "content-security-policy": `${headers["content-security-policy"]}; ${sandbox}`,
  };
}
