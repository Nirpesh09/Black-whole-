import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { APEX_ADS_TXT, apexMetaFileResponse } from "@/lib/apex-meta-files";

// Apex/app-host ads.txt, served from code so tenant hosts can answer with
// an empty record instead of the apex ad-seller identity (see
// src/lib/apex-meta-files.ts). Tenant subdomains never reach this route:
// handleSiteRequest intercepts them first.
export const Route = createFileRoute("/ads.txt")({
  server: {
    handlers: {
      GET: async () => apexMetaFileResponse(APEX_ADS_TXT),
    },
  },
});
