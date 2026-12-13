import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { APEX_ROBOTS_TXT, apexMetaFileResponse } from "@/lib/apex-meta-files";

// Apex/app-host robots.txt, served from code so tenant hosts can answer
// differently (see src/lib/apex-meta-files.ts). Tenant subdomains never
// reach this route: handleSiteRequest intercepts them first.
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => apexMetaFileResponse(APEX_ROBOTS_TXT),
    },
  },
});
