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
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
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

      const path = new URL(request.url).pathname;
      const isDocument =
        (request.method === "GET" || request.method === "HEAD") &&
        (request.headers.get("accept")?.includes("text/html") ||
          request.headers.get("sec-fetch-dest") === "document") &&
        !/^\/(?:api|lovable|_serverFn|assets|\.well-known)(?:\/|$)/.test(path);
      if (isDocument) {
        const { clientIp } = await import("./lib/auth-guard.server");
        const ip = clientIp(request.headers);
        if (ip) {
          const { checkBan } = await import("./lib/ban-enforcement.server");
          const verdict = await checkBan({ ip });
          if (verdict.banned && !verdict.unavailable) {
            const html =
              '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access restricted · Black Whole</title></head><body style="color:#fff;background:#101018;font:16px system-ui;padding:48px"><main><h1>Access restricted</h1><p>Your network is restricted from accessing Black Whole.</p><p>If this is a mistake, contact <a style="color:#aaaaff" href="mailto:support@blackwhole.online">support@blackwhole.online</a>.</p></main></body></html>';
            return new Response(request.method === "HEAD" ? null : html, {
              status: 403,
              headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "private, no-store",
                "x-robots-tag": "noindex",
                "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
              },
            });
          }
        }
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(
        markPrivateDocument(request.url, maintenanceDocumentStatus(response, request.url)),
      );
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
