// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tree = readFileSync("src/routeTree.gen.ts", "utf8");

describe("standalone Game Builder routes", () => {
  it("mounts both game pages under authentication, not Superagent or the gallery", () => {
    expect(tree).toMatch(
      /AuthenticatedAgentGamesIndexRouteImport\.update\(\{\s*id: '\/agent_\/games\/',\s*path: '\/agent\/games\/',\s*getParentRoute: \(\) => AuthenticatedRouteRoute,/,
    );
    expect(tree).toMatch(
      /AuthenticatedAgentGamesBuildProjectIdRouteImport\.update\(\{\s*id: '\/agent_\/games\/build\/\$projectId',\s*path: '\/agent\/games\/build\/\$projectId',\s*getParentRoute: \(\) => AuthenticatedRouteRoute,/,
    );
    expect(tree).toMatch(
      /AuthenticatedAgentChatRouteImport\.update\(\{\s*id: '\/chat',\s*path: '\/chat',\s*getParentRoute: \(\) => AuthenticatedAgentRoute,/,
    );
  });
});
