import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plug, Copy, Check, Terminal as TerminalIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/agent/mcp")({
  component: McpPage,
});

const ENDPOINT = "https://blackwhole.online/.mcp/invoke-tool/{tool}";

type Client = {
  id: string;
  name: string;
  how: string;
  config: string;
};

const CLIENTS: Client[] = [
  {
    id: "claude",
    name: "Claude",
    how: "Claude Desktop / claude.ai → Settings → Connectors → Add custom connector, then paste the URL. Claude discovers the tools itself once you approve the OAuth screen.",
    config: `{
  "mcpServers": {
    "black-whole": {
      "type": "http",
      "url": "https://blackwhole.online/.mcp/invoke-tool/{tool}"
    }
  }
}`,
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    how: "ChatGPT → Settings → Connectors → Advanced → Developer mode on → Create connector. Give it a name and the URL above. ChatGPT needs a public HTTPS URL, which this is.",
    config: `Name: Black Whole
URL:  https://blackwhole.online/.mcp/invoke-tool/{tool}
Authentication: OAuth (ChatGPT opens the consent screen)`,
  },
  {
    id: "gemini",
    name: "Gemini",
    how: "Gemini CLI → add the server to your settings file, or use the Gemini API's MCP support with the same URL. It authenticates with the same OAuth flow.",
    config: `{
  "mcpServers": {
    "black-whole": {
      "httpUrl": "https://blackwhole.online/.mcp/invoke-tool/{tool}"
    }
  }
}`,
  },
];

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2">
      <span className="shrink-0 text-xs font-medium uppercase tracking-wide text-neutral-500">
        {label}
      </span>
      <code className="min-w-0 flex-1 truncate text-sm text-neutral-800">{value}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          } catch {
            /* clipboard blocked; the text is selectable */
          }
        }}
        className="shrink-0 rounded-md p-1.5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900"
        aria-label={`Copy ${label}`}
      >
        {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

function McpPage() {
  const [tab, setTab] = useState<string>("claude");
  const active = CLIENTS.find((c) => c.id === tab) ?? CLIENTS[0];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <div className="mb-6 flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-neutral-100 p-2">
          <Plug className="h-5 w-5 text-neutral-700" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">MCP server</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Connect an outside AI to Black Whole and let it build in your account. It can create a
            project, write the files, read them back, and hand you the live preview URL.
          </p>
        </div>
      </div>

      <div className="mb-6 space-y-2">
        <CopyRow label="Endpoint" value={ENDPOINT} />
        <CopyRow label="Discovery" value="https://blackwhole.online/.mcp/list-tools" />
      </div>

      <div className="mb-6 rounded-xl border border-neutral-200 p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <TerminalIcon className="h-4 w-4" /> What the AI can do
        </h2>
        <ul className="space-y-1.5 text-sm text-neutral-700">
          <li><code className="text-neutral-900">list_projects</code> · <code className="text-neutral-900">create_project</code> — find or start a site</li>
          <li><code className="text-neutral-900">write_file</code> · <code className="text-neutral-900">read_file</code> · <code className="text-neutral-900">list_files</code> · <code className="text-neutral-900">delete_file</code> — actually build it</li>
          <li><code className="text-neutral-900">get_preview_url</code> — the live link to show you</li>
          <li><code className="text-neutral-900">list_threads</code> · <code className="text-neutral-900">get_project</code> · <code className="text-neutral-900">update_project</code> — context and metadata</li>
        </ul>
        <p className="mt-3 text-xs text-neutral-500">
          Every call runs as you, under row-level security. The server can only touch projects you
          own, and only while your OAuth consent is live.
        </p>
      </div>

      <div className="rounded-xl border border-neutral-200">
        <div className="flex gap-1 border-b border-neutral-200 p-2">
          {CLIENTS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setTab(c.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === c.id
                  ? "bg-neutral-900 text-white"
                  : "text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="space-y-3 p-4">
          <p className="text-sm text-neutral-700">{active.how}</p>
          <pre className="overflow-x-auto rounded-lg bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-100">
            {active.config}
          </pre>
        </div>
      </div>
    </div>
  );
}
