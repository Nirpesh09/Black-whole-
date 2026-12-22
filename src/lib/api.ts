// ---------------------------------------------------------------------------
// Shared API helpers: a consistent JSON envelope, safe body reading, and
// method assertions. Responses NEVER include stack traces or internal
// details — errors are sanitized { code, message } envelopes.
// ---------------------------------------------------------------------------

export interface ApiOk<T> {
  ok: true;
  data: T;
}

export interface ApiErrorBody {
  ok: false;
  error: { code: string; message: string };
}

/** 2xx JSON envelope. */
export function ok<T>(data: T, status = 200): Response {
  const body: ApiOk<T> = { ok: true, data };
  return Response.json(body, { status });
}

/** Error JSON envelope. Never pass stacks or raw upstream text here. */
export function err(code: string, message: string, status = 400): Response {
  const body: ApiErrorBody = { ok: false, error: { code, message } };
  return Response.json(body, { status });
}

/**
 * Assert the request uses one of the allowed methods.
 * Returns null when fine, otherwise a 405 Response.
 */
export function assertMethod(req: Request, ...methods: string[]): Response | null {
  if (!methods.includes(req.method)) {
    return err("method_not_allowed", `Method ${req.method} is not allowed for this endpoint.`, 405);
  }
  return null;
}

export type JsonBodyResult<T> =
  | { ok: true; body: T }
  | { ok: false; response: Response };

/**
 * Read and JSON-parse the request body with a hard byte cap.
 * Rejects oversized payloads with 413 and malformed JSON with 400 —
 * so callers never see an unhandled throw from request.json().
 */
export async function readJsonBody<T>(req: Request, maxBytes = 1_048_576): Promise<JsonBodyResult<T>> {
  const lengthHeader = req.headers.get("content-length");
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (!Number.isNaN(declared) && declared > maxBytes) {
      return { ok: false, response: err("payload_too_large", "Request body exceeds the 1 MB limit.", 413) };
    }
  }

  const reader = req.body?.getReader();
  if (!reader) {
    return { ok: false, response: err("invalid_json", "Request body is not valid JSON.", 400) };
  }

  try {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        return { ok: false, response: err("payload_too_large", "Request body exceeds the 1 MB limit.", 413) };
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder().decode(merged);
    const body = JSON.parse(text) as T;
    return { ok: true, body };
  } catch {
    return { ok: false, response: err("invalid_json", "Request body is not valid JSON.", 400) };
  }
}

/**
 * Map an unexpected server-side failure to a sanitized 500 envelope.
 * The real error is logged server-side only.
 */
export function internalError(errorCode = "internal_error"): Response {
  return err(errorCode, "Something went wrong on our end. Please try again.", 500);
}

/** Ensure API clients receive a stable parseable error on unexpected failures. */
export function apiFailure(request: Request, cause?: unknown): Response | null {
  if (!new URL(request.url).pathname.startsWith("/api/")) return null;
  if (cause instanceof Error && cause.message.startsWith("Missing Supabase environment variable")) {
    return err("service_unavailable", "Account services are temporarily unavailable.", 503);
  }
  return err("internal_error", "The request could not be completed.", 500);
}
