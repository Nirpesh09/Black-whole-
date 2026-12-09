export function siteConsoleViewAction(published: boolean | null, liveUrl: string) {
  if (published === true) return { kind: "live", href: liveUrl } as const;

  return {
    kind: "draft",
    to: "/workspace/$projectId",
    search: { pane: "preview" },
  } as const;
}

export function workspaceInitialPane(value: unknown): "preview" | undefined {
  return value === "preview" ? "preview" : undefined;
}
