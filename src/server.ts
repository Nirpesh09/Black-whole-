import { apiFailure } from "./lib/api";
import "./lib/ws-polyfill";
import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { maintenanceDocumentStatus } from "./lib/maintenance-response";
import { markPrivateDocument } from "./lib/publisher-document-policy";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(request: Request, response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  const cause = consumeLastCapturedError();
  console.error(cause ?? new Error(`h3 swallowed SSR error: ${body}`));
  return apiFailure(request, cause) ?? new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // Published sites answer here, before React exists in the picture: their
      // own HTML, their own status codes, their own form endpoint. Returning
      // null means "this is the app", and the app renders as usual.
      const { handleSiteRequest } = await import("./lib/site-platform.request.server");
      const siteResponse = await handleSiteRequest(request);
      if (siteResponse) return siteResponse;

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(
        request,
        markPrivateDocument(request.url, maintenanceDocumentStatus(response, request.url)),
      );
    } catch (error) {
      console.error(error);
      return apiFailure(request, error) ?? new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
