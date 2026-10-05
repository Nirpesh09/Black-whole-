import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listProjects from "./tools/list-projects";
import getProject from "./tools/get-project";
import createProject from "./tools/create-project";
import updateProject from "./tools/update-project";
import listThreads from "./tools/list-threads";

// The OAuth issuer MUST be the direct Supabase host. On publish, SUPABASE_URL is
// rewritten to the `.lovable.cloud` proxy, which mcp-js rejects (RFC 8414 issuer
// mismatch). The project ref survives publish unchanged; Vite inlines the literal
// at build time. The fallback only keeps the issuer well-formed during the
// throwaway manifest-extract eval — a real token never verifies against it.
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "warp-mcp",
  title: "Black Whole Superagent MCP",
  version: "0.1.0",
  instructions:
    "Tools for Black Whole. Manage the signed-in user's projects (list, read, create, update) and list their Superagent chat threads. All actions run as the authenticated user under row-level security.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listProjects, getProject, createProject, updateProject, listThreads],
});
