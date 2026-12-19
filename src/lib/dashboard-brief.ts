const BUILD_TYPE_BRIEF = {
  web: "Build type: Web application — a multi-screen product with real navigation, persistent state and a data layer. Build the working app shell first, then each screen.",
  mobile:
    "Build type: Mobile application — phone-first for a 390px viewport, bottom navigation, thumb-reachable primary actions, native-feeling transitions and an installable web-app manifest.",
  landing:
    "Build type: Landing page — one scrolling page built to convert: a single hero promise, proof, features, pricing, FAQ and one strong closing call to action. No app navigation.",
};

const separator = "\n\nRequest: ";

export function dashboardBrief(type: string, request: string) {
  const key = type === "mobile" || type === "landing" ? type : "web";
  return BUILD_TYPE_BRIEF[key] + separator + request;
}

/** Only remove the wrapper Studio added. Keep the full prompt for the model. */
export function requestedContent(brief: string) {
  for (const label of Object.values(BUILD_TYPE_BRIEF)) {
    const prefix = label + separator;
    if (brief.startsWith(prefix)) return brief.slice(prefix.length);
  }
  return brief;
}
