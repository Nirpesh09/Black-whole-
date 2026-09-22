import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Brain, Folder, Plug, Search, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SuperagentLogo } from "@/components/agent/SuperagentLogo";

export const Route = createFileRoute("/_authenticated/agent/")({
  head: () => ({
    meta: [
      { title: "Superagent — Warp AI" },
      { name: "description", content: "Research, organize context, and manage advanced AI work with Warp Superagent." },
      { property: "og:title", content: "Superagent — Warp AI" },
      { property: "og:description", content: "Research, organize context, and manage advanced AI work with Warp Superagent." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AgentIndex,
});

function AgentIndex() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
      <div className="border-b border-[#E5E5E0] px-6 py-8 sm:px-10 sm:py-12">
        <SuperagentLogo size={64} />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-[#6366F1]">Independent agent workspace</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold text-[#1A1A1A] sm:text-5xl">Superagent</h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-[#6B6B6B] sm:text-base">
          Research live sources, organize reusable context, connect services, and prepare work before opening a project builder.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild><Link to="/dashboard">Open project studio <ArrowRight className="h-4 w-4" /></Link></Button>
          <Button asChild variant="outline"><Link to="/agent/connectors"><Plug className="h-4 w-4" /> Connect services</Link></Button>
        </div>
      </div>
      <div className="grid gap-px bg-[#E5E5E0] sm:grid-cols-2">
        {[
          { to: "/agent/connectors" as const, icon: Search, title: "Research and integrations", text: "Connect the sources and tools Superagent can use." },
          { to: "/agent/files" as const, icon: Folder, title: "Files", text: "Inspect the files available to your agent." },
          { to: "/agent/memory" as const, icon: Brain, title: "Memory", text: "Review durable context remembered across work." },
          { to: "/agent/settings" as const, icon: Settings, title: "Agent settings", text: "Control behavior, identity, and connected capabilities." },
        ].map(({ to, icon: Icon, title, text }) => (
          <Link key={to} to={to} className="group bg-white p-6 transition hover:bg-[#FAFAF8] sm:p-8">
            <Icon className="h-5 w-5 text-[#6366F1]" />
            <h2 className="mt-4 text-base font-semibold text-[#1A1A1A]">{title}</h2>
            <p className="mt-1 text-sm leading-6 text-[#6B6B6B]">{text}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#6366F1]">Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}
