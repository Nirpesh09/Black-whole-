const PRIVATE_SCREEN =
  /^\/(?:auth|dashboard|agent|workspace|settings|projects|onboarding|usage|admin|owner)(?:\/|$)/;

export function markPrivateDocument(requestUrl: string, response: Response): Response {
  if (
    response.status !== 200 ||
    !response.headers.get("content-type")?.toLowerCase().includes("text/html") ||
    !PRIVATE_SCREEN.test(new URL(requestUrl).pathname)
  ) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.append("X-Robots-Tag", "noindex, follow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
