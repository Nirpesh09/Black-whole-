import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Monitor,
  Tablet,
  Smartphone,
  RefreshCw,
  Copy,
  Rocket,
  MessageSquarePlus,
  X,
  History,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  publishGeneratedSite,
  listGeneratedVersions,
  getGeneratedSite,
} from "@/lib/agent-chat.functions";

export type ActiveSite = {
  siteId: string | null;
  code: string;
  version: number;
  projectId: string | null;
};

type Viewport = "desktop" | "tablet" | "mobile";
const WIDTHS: Record<Viewport, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "390px",
};

export function LivePreviewPanel({
  agentId,
  site,
  onClose,
  onAskChanges,
  onLoadVersion,
}: {
  agentId: string;
  site: ActiveSite;
  onClose: () => void;
  onAskChanges: () => void;
  onLoadVersion: (s: ActiveSite) => void;
}) {
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [refreshKey, setRefreshKey] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<
    { id: string; version: number; prompt: string; created_at: string }[]
  >([]);
  const publishFn = useServerFn(publishGeneratedSite);
  const versionsFn = useServerFn(listGeneratedVersions);
  const getSiteFn = useServerFn(getGeneratedSite);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    versionsFn({ data: { agentId } })
      .then((v) => setVersions(v as typeof versions))
      .catch(() => {});
  }, [agentId, site.version, versionsFn]);

  async function publish() {
    if (!site.siteId) {
      toast.error("This version can't be published yet.");
      return;
    }
    const name = window.prompt("Name this site (used in its public URL):", "My Warp Site");
    if (!name) return;
    setPublishing(true);
    try {
      const res = await publishFn({ data: { siteId: site.siteId, siteName: name } });
      toast.success("Published!", {
        description: `Live at ${res.path}`,
        action: {
          label: "Open",
          onClick: () => window.open(res.path, "_blank"),
        },
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setPublishing(false);
    }
  }

  async function loadVersion(id: string) {
    try {
      const s = await getSiteFn({ data: { siteId: id } });
      onLoadVersion({
        siteId: s.id,
        code: s.generated_code,
        version: s.version,
        projectId: s.project_id,
      });
      setShowVersions(false);
    } catch {
      toast.error("Couldn't load that version");
    }
  }

  return (
    <motion.div
      initial={{ x: "100%", opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: "100%", opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 30 }}
      className="flex h-full flex-col border-l"
      style={{ background: "#FFFFFF", borderColor: "#E5E5E0", color: "#1A1A1A" }}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5" style={{ borderColor: "#E5E5E0" }}>
        <span className="mr-1 rounded-md px-2 py-0.5 text-[11px] font-semibold" style={{ background: "rgba(99,102,241,0.12)", color: "#6366F1" }}>
          v{site.version}
        </span>
        <div className="flex items-center gap-0.5 rounded-lg p-0.5" style={{ background: "#F3F3F1" }}>
          {(["desktop", "tablet", "mobile"] as Viewport[]).map((v) => {
            const Icon = v === "desktop" ? Monitor : v === "tablet" ? Tablet : Smartphone;
            const active = viewport === v;
            return (
              <button
                key={v}
                onClick={() => setViewport(v)}
                className="grid h-7 w-7 place-items-center rounded-md transition"
                style={{
                  background: active ? "#6366F1" : "transparent",
                  color: active ? "#FFFFFF" : "#6B6B6B",
                }}
                aria-label={v}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="grid h-7 w-7 place-items-center rounded-md transition hover:bg-[#F3F3F1]"
          style={{ color: "#6B6B6B" }}
          aria-label="Refresh"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            navigator.clipboard.writeText(site.code);
            toast.success("Code copied");
          }}
          className="grid h-7 w-7 place-items-center rounded-md transition hover:bg-[#F3F3F1]"
          style={{ color: "#6B6B6B" }}
          aria-label="Copy code"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        <div className="relative">
          <button
            onClick={() => setShowVersions((s) => !s)}
            className="grid h-7 w-7 place-items-center rounded-md transition hover:bg-[#F3F3F1]"
            style={{ color: "#6B6B6B" }}
            aria-label="Version history"
          >
            <History className="h-3.5 w-3.5" />
          </button>
          {showVersions && (
            <div
              className="absolute right-0 top-full z-50 mt-1 max-h-64 w-64 overflow-y-auto rounded-xl border p-1 shadow-xl"
              style={{ background: "#FFFFFF", borderColor: "#E5E5E0" }}
            >
              {versions.map((v) => (
                <button
                  key={v.id}
                  onClick={() => loadVersion(v.id)}
                  className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-[#F3F3F1]"
                  style={{ background: v.id === site.siteId ? "rgba(99,102,241,0.1)" : "transparent" }}
                >
                  <div className="font-medium" style={{ color: "#1A1A1A" }}>Version {v.version}</div>
                  <div className="truncate" style={{ color: "#6B6B6B" }}>{v.prompt}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={onAskChanges}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:bg-[#F3F3F1]"
            style={{ borderColor: "#E5E5E0", color: "#1A1A1A" }}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" /> Ask for changes
          </button>
          <button
            onClick={publish}
            disabled={publishing}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4F46E5] disabled:opacity-60"
            style={{ background: "#6366F1" }}
          >
            {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />}
            Publish
          </button>
          <button
            onClick={onClose}
            className="grid h-7 w-7 place-items-center rounded-md transition hover:bg-[#F3F3F1]"
            style={{ color: "#6B6B6B" }}
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Preview */}
      <div className="flex-1 overflow-auto p-4" style={{ background: "#0a0a16" }}>
        <div
          className="mx-auto h-full overflow-hidden rounded-xl border bg-white shadow-2xl transition-all"
          style={{ width: WIDTHS[viewport], borderColor: "rgba(129,140,248,0.15)" }}
        >
          <iframe
            key={refreshKey}
            ref={iframeRef}
            title="Live preview"
            srcDoc={site.code}
            sandbox="allow-scripts allow-forms allow-popups allow-same-origin"
            className="h-full w-full"
            style={{ minHeight: "70vh", border: "none" }}
          />
        </div>
      </div>
      <div className="flex items-center justify-center gap-1.5 border-t py-1.5 text-[10px] opacity-40" style={{ borderColor: "rgba(129,140,248,0.12)" }}>
        <ExternalLink className="h-3 w-3" /> Live sandboxed preview · edits keep the conversation going
      </div>
    </motion.div>
  );
}
