import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listProjects from "./tools/list-projects";
import getProject from "./tools/get-project";
import createProject from "./tools/create-project";
import updateProject from "./tools/update-project";
import deleteProject from "./tools/delete-project";
import publishProject from "./tools/publish-project";
import listThreads from "./tools/list-threads";
import createThread from "./tools/create-thread";
import getThreadMessages from "./tools/get-thread-messages";
import sendThreadMessage from "./tools/send-thread-message";
import getProjectMessages from "./tools/get-project-messages";
import planBuild from "./tools/plan-build";
import { getAgentRunsTool, getAgentRunTool } from "./tools/get-agent-runs";
import listFiles from "./tools/list-files";
import readFile from "./tools/read-file";
import writeFile from "./tools/write-file";
import deleteFile from "./tools/delete-file";
import getPreviewUrl from "./tools/get-preview-url";

// AUTH — how a caller authenticates to /mcp (and /.mcp/list-tools,
// /.mcp/invoke-tool/*):
//
//   Authorization: Bearer <Supabase access token (JWT)>
//
// The token is the signed-in user's Supabase JWT (aud "authenticated"),
// verified against the Supabase project's JWKS — the same token the web app
// uses. There is NO API-key auth on these routes: no gateway agent key,
// no x-api-key header, no agent_keys table anywhere in the repo. A request
// with no (or an invalid/expired) token gets 401 {"error":"unauthorized"}
// plus a WWW-Authenticate Bearer challenge — that is correct MCP OAuth
// behaviour, not a bug. A client that cannot do the OAuth flow can take a
// token from a signed-in browser session (Supabase session access token)
// and send it as the Bearer token. See src/lib/mcp/README.md.
//
// The OAuth issuer MUST be the direct Supabase host. On publish, SUPABASE_URL is
// rewritten to the `.lovable.cloud` proxy, which mcp-js rejects (RFC 8414 issuer
// mismatch). The project ref survives publish unchanged; Vite inlines the literal
// at build time. The fallback only keeps the issuer well-formed during the
// throwaway manifest-extract eval — a real token never verifies against it.
const projectRef =
  process.env.BW_SUPABASE_URL?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] ??
  import.meta.env.VITE_SUPABASE_PROJECT_ID ??
  process.env.SUPABASE_URL?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] ??
  import.meta.env.VITE_SUPABASE_URL?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] ??
  "project-ref-unset";

export default defineMcp({
  name: "warp-mcp",
  title: "Black Whole Superagent MCP",
  version: "0.2.0",
  instructions:
    "Tools for Black Whole, a website builder. Auth: every call needs a Supabase user JWT as a Bearer token (see src/lib/mcp/README.md); without one the server answers 401. To build a site: create_project (or pick one with list_projects), plan_build for a name/summary/steps/file list, then write_file with full file contents — write index.html and it goes live at the returned preview URL. publish_project publishes it and returns the live public URL. list_files/read_file let you edit precisely, delete_file removes a path, get_preview_url shows the user their site. Threads: create_thread, send_thread_message (stores the message; the Superagent reply comes from the chat run, not this call), get_thread_messages. Runs: get_agent_runs/get_agent_run watch builds started in the workspace. All actions run as the signed-in user under row-level security.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listProjects,
    getProject,
    createProject,
    updateProject,
    deleteProject,
    publishProject,
    listThreads,
    createThread,
    getThreadMessages,
    sendThreadMessage,
    getProjectMessages,
    planBuild,
    getAgentRunsTool,
    getAgentRunTool,
    listFiles,
    readFile,
    writeFile,
    deleteFile,
    getPreviewUrl,
  ],
});
