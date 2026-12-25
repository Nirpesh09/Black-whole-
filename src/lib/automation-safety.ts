/** A test filter is a single literal name or path. It must never provide runner options. */
export function testFilterArgument(input: string | null | undefined) {
  const filter = input?.trim();
  if (!filter) return "";
  if (filter.length > 200 || filter.startsWith("-") || !/^[\p{L}\p{N} ._/@:+-]+$/u.test(filter)) {
    throw new Error("Use a test name or file path without command options or shell characters.");
  }
  return "'" + filter + "'";
}

/** A sync or PR cannot establish a new binding to an existing remote. */
export function linkedDestination(linked: string | null, request?: string | null) {
  const name = request?.trim();
  if (name?.includes("/") && linked?.toLowerCase() !== name.toLowerCase()) {
    throw new Error("Link this repository in project settings first.");
  }
  return linked;
}
