import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listProjects from "./tools/list-projects";
import getProject from "./tools/get-project";
import createProject from "./tools/create-project";
import updateProject from "./tools/update-project";
import listThreads from "./tools/list-threads";
import listFiles from "./tools/list-files";
import readFile from "./tools/read-file";
import writeFile from "./tools/write-file";
import deleteFile from "./tools/delete-file";
import getPreviewUrl from "./tools/get-preview-url";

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
    "Tools for Black Whole, a website builder. To build a site: create_project (or pick one with list_projects), then write_file with full file contents — write index.html and it goes live at the returned preview URL. list_files/read_file let you edit precisely, delete_file removes a path, get_preview_url shows the user their site. All actions run as the signed-in user under row-level security.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listProjects,
    getProject,
    createProject,
    updateProject,
    listThreads,
    listFiles,
    readFile,
    writeFile,
    deleteFile,
    getPreviewUrl,
  ],
});
