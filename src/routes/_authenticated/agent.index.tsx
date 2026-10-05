import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Brain, Folder, MessageSquare, Plug, Settings, TerminalSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";

export const Route = createFileRoute("/_authenticated/agent/")({
  head: () => ({
    meta: [
      { title: "Superagent — Black Whole" },
      {
        name: "description",
        content:
          "Chat with Black Whole Superagent while she searches the live web, opens real pages in a browser beside you, and runs real commands.",
      },
      { property: "og:title", content: "Superagent — Black Whole" },
      {
        property: "og:description",
        content:
          "Chat with Black Whole Superagent while she searches the live web, opens real pages in a browser beside you, and runs real commands.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AgentIndex,
});

const CARDS = [
  {
    to: "/agent/chat" as const,
    icon: MessageSquare,
    title: "Chat with her",
    text: "Talk to Superagent while she searches, browses and runs real commands.",
  },
  {
    to: "/agent/commands" as const,
    icon: TerminalSquare,
    title: "Commands",
    text: "Run real commands on a disposable machine with package installs.",
  },
  {
    to: "/agent/connectors" as const,
    icon: Plug,
    title: "Integrations",
    text: "Connect the services Superagent is allowed to use.",
  },
  {
    to: "/agent/files" as const,
    icon: Folder,
    title: "Files",
    text: "Inspect the files available to your agent.",
  },
  {
    to: "/agent/memory" as const,
    icon: Brain,
    title: "Memory",
    text: "Review durable context remembered across work.",
  },
  {
    to: "/agent/settings" as const,
    icon: Settings,
    title: "Agent settings",
    text: "Control behavior, identity, and connected capabilities.",
  },
];

function AgentIndex() {
  return (
    <div className="studio-panel overflow-hidden rounded-3xl">
      <div className="border-b border-border px-6 py-8 sm:px-10 sm:py-12">
        <SuperagentLogo size={64} />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Independent agent workspace
        </p>
         <h1 className="mt-2 max-w-2xl font-display text-3xl font-bold tracking-[-.04em] text-foreground sm:text-5xl">
          Superagent
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          She feels, thinks and executes: live search, a real browser you can watch, and real commands
          on an isolated machine.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/agent/chat">
              Chat with Superagent <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/dashboard">Open project studio</Link>
          </Button>
        </div>
      </div>
      <div className="grid gap-px bg-border sm:grid-cols-2">
        {CARDS.map(({ to, icon: Icon, title, text }) => (
          <Link key={to} to={to} className="group bg-card p-6 transition hover:bg-primary/5 sm:p-8">
            <Icon className="h-5 w-5 text-primary" />
            <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary">
              Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
