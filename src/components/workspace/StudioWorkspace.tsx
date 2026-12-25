import { useQuietEffects } from "@/components/global/useQuietEffects";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Code2,
  Columns2,
  Copy,
  Crosshair,
  Download,
  Eye,
  Ellipsis,
  ExternalLink,
  FileCode2,
  Folder,
  History,
  Maximize2,
  MessageSquare,
  Minimize2,
  Monitor,
  Smartphone,
  Tablet,
  Terminal,
} from "lucide-react";
import { toast } from "sonner";
import type { Activity, AnyPart } from "@/components/agent/activity";
import { terminalFromParts, formatDuration } from "@/lib/agent-terminal";
import { projectPages, previewRouteUrl } from "@/lib/project-pages";
import { NormalRunTimeline, Pulse } from "./NormalRunTimeline";
import { ProjectSwitcher } from "./ProjectSwitcher";
import { InlineDiffs, ImageArtifacts } from "./AgentUx";
import "./studio-workspace.css";

type Tab = "preview" | "code" | "activity";
type Layout = "chat" | "split" | "preview";
type Device = "desktop" | "tablet" | "mobile";
type Source = { path: string; content: string };
type Props = {
  projectId: string;
  name: string;
  chat: ReactNode;
  actions: ReactNode;
  dialogs: ReactNode;
  layout: Layout;
  view: Tab;
  mobile: "chat" | "preview";
  navigate: (layout: Layout, tab: Tab) => void;
  busy: boolean;
  files: Source[];
  activity: Activity | null;
  parts: AnyPart[];
  preview: {
    ready: boolean;
    pending: boolean;
    src?: string;
    doc?: string;
    published?: string;
    frame: RefObject<HTMLIFrameElement | null>;
  };
  xray: boolean;
  toggleXray: () => void;
  download?: () => void;
};

const tabs = [
  ["chat", MessageSquare, "Chat"],
  ["preview", Eye, "Preview"],
  ["code", Code2, "Code"],
  ["activity", History, "Activity"],
] as const;

/** Group only persisted files. Nested folders come from real source paths. */
function FileTree({
  files,
  selected,
  select,
  prefix = "",
}: {
  files: Source[];
  selected: string;
  select: (path: string) => void;
  prefix?: string;
}) {
  const folders = new Map<string, Source[]>();
  const direct: Source[] = [];
  for (const file of files) {
    const relative = file.path.replace(/^\/+/, "").slice(prefix.length);
    const slash = relative.indexOf("/");
    if (slash < 0) direct.push(file);
    else {
      const name = relative.slice(0, slash);
      const group = folders.get(name) ?? [];
      group.push(file);
      folders.set(name, group);
    }
  }
  return (
    <div className="ink-file-tree">
      {[...folders.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, group]) => (
          <details key={prefix + name} open>
            <summary title={prefix + name}>
              <Folder size={14} />
              <span>{name}</span>
            </summary>
            <FileTree
              files={group}
              selected={selected}
              select={select}
              prefix={prefix + name + "/"}
            />
          </details>
        ))}
      {direct
        .sort((a, b) => a.path.localeCompare(b.path))
        .map((file) => (
          <button
            type="button"
            key={file.path}
            title={file.path}
            aria-pressed={file.path === selected}
            onClick={() => select(file.path)}
          >
            <FileCode2 size={15} />
            <span>{file.path.split("/").pop()}</span>
          </button>
        ))}
    </div>
  );
}

function SourceBrowser({ files }: { files: Source[] }) {
  const [path, select] = useState("");
  const [copied, setCopied] = useState("");
  const file = files.find((f) => f.path === path) ?? files[0];
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  if (!file) return <p className="ink-empty">Saved files will appear here.</p>;
  return (
    <div className="ink-source">
      <nav aria-label="Project files">
        <h3>
          Files <small>{files.length}</small>
        </h3>
        <FileTree files={files} selected={file.path} select={select} />
      </nav>
      <section>
        <header>
          <span>{file.path}</span>
          <button
            type="button"
            title="Copy file"
            aria-label="Copy file"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(file.content);
                setCopied(file.path);
              } catch {
                toast.error("Could not copy the file. Select the code to copy it manually.");
              }
            }}
          >
            {copied === file.path ? <Check /> : <Copy />}
          </button>
        </header>
        <pre key={file.path} tabIndex={0}>
          <code>{file.content}</code>
        </pre>
      </section>
    </div>
  );
}

function ActivityLog({ activity, parts, busy }: Pick<Props, "activity" | "parts" | "busy">) {
  if (!activity) return <p className="ink-empty">Activity will appear when you start a task.</p>;
  const { commands } = terminalFromParts(parts);
  return (
    <section className="ink-log" aria-label="Run details">
      <h2>Activity</h2>
      <NormalRunTimeline parts={parts} activity={activity} live={busy} detailed />
      <InlineDiffs parts={parts} />
      <ImageArtifacts parts={parts} />
      {commands.length > 0 && (
        <section>
          <h3>
            <Terminal size={16} /> Commands
          </h3>
          {commands.map((cmd) => (
            <details key={cmd.id}>
              <summary>
                <code>{cmd.command}</code>{" "}
                {cmd.exitCode != null
                  ? " · exit " + cmd.exitCode
                  : busy && cmd.running
                    ? " · running"
                    : ""}{" "}
                {formatDuration(cmd.durationMs)}
              </summary>
              <pre>
                {[cmd.stdout, cmd.stderr].filter(Boolean).join("\n") || "No output recorded."}
              </pre>
            </details>
          ))}
        </section>
      )}
      {activity.files.length > 0 && (
        <section>
          <h3>
            <FileCode2 size={16} /> Project files
          </h3>
          {activity.files.map((f) => (
            <div className="ink-file" key={f.path}>
              <code>{f.path}</code>
              <small>{f.bytes.toLocaleString()} B</small>
            </div>
          ))}
        </section>
      )}
    </section>
  );
}

export function StudioWorkspace({
  projectId,
  name,
  chat,
  actions,
  dialogs,
  layout,
  view,
  mobile,
  navigate,
  busy,
  files,
  activity,
  parts,
  preview,
  xray,
  toggleXray,
  download,
}: Props) {
  const quiet = useQuietEffects();
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = matchMedia("(max-width: 767px)");
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const [device, setDevice] = useState<Device>("desktop");
  const [actionsOpen, setActionsOpen] = useState(false);
  const [chosenPage, setChosenPage] = useState({ route: "/", sequence: 0 });
  const [displayedPage, setDisplayedPage] = useState<string | null>(null);
  const pages = projectPages(files);
  const page =
    pages.find((item) => item.route === (displayedPage ?? chosenPage.route))?.route ??
    pages[0]?.route ??
    "/";
  const targetPage =
    pages.find((item) => item.route === chosenPage.route)?.route ?? pages[0]?.route ?? "/";
  // The frame's internal navigation is not a reason to reload it.
  // Observe only messages from this sandboxed frame and only known routes.
  useEffect(() => {
    const onRoute = (event: MessageEvent) => {
      const frame = preview.frame.current;
      if (!frame || event.source !== frame.contentWindow || event.origin !== "null") return;
      if (event.data?.type !== "bw-preview-route" || typeof event.data.route !== "string") return;
      if (pages.some((item) => item.route === event.data.route)) setDisplayedPage(event.data.route);
    };
    window.addEventListener("message", onRoute);
    return () => window.removeEventListener("message", onRoute);
  }, [preview.frame, pages]);
  // A fresh signed URL can come from a saved edit; reopen the current route
  // rather than dropping the user back to home.
  const sourceRef = useRef(preview.src);
  useEffect(() => {
    if (sourceRef.current === preview.src) return;
    sourceRef.current = preview.src;
    setChosenPage((previous) => ({ ...previous, route: page }));
  }, [preview.src, page]);
  const pageSrc = preview.src ? previewRouteUrl(preview.src, targetPage) : undefined;
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pause = () => root.current?.toggleAttribute("data-paused", document.hidden);
    pause();
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  useEffect(() => {
    if (!full) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [full]);
  useEffect(() => {
    if (layout === "chat" || (narrow && mobile === "chat")) setFull(false);
  }, [layout, narrow, mobile]);
  const stageOpen = layout !== "chat";
  const active = stageOpen && !(narrow && mobile === "chat") ? view : "chat";
  return (
    <div
      ref={root}
      className="ink ink-shell"
      data-quiet={quiet}
      data-layout={layout}
      data-mobile={mobile}
      data-full={full && stageOpen}
      data-busy={busy}
      data-tools={actionsOpen}
    >
      <header className="ink-top">
        <div className="ink-project">
          <Link to="/dashboard" aria-label="Back to dashboard" title="Dashboard">
            <ArrowLeft size={18} />
          </Link>
          <ProjectSwitcher projectId={projectId} projectName={name} />
        </div>
        <button
          type="button"
          className="ink-more"
          aria-expanded={actionsOpen}
          aria-controls="ink-tools"
          aria-label="Project actions"
          onClick={() => setActionsOpen(!actionsOpen)}
        >
          <Ellipsis size={20} />
        </button>
        <div id="ink-tools" className="ink-tools">
          {actions}
        </div>
      </header>
      <nav aria-label="Workspace views" className="ink-nav">
        {tabs.map(([id, Icon, label]) => (
          <button
            key={id}
            aria-pressed={active === id}
            type="button"
            onClick={() => {
              setFull(false);
              setActionsOpen(false);
              if (id === "chat") navigate("chat", view);
              else navigate(layout === "split" ? "split" : "preview", id);
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        <button
          type="button"
          className="ink-split"
          aria-label="Split view"
          title="Split view"
          aria-pressed={layout === "split"}
          onClick={() => navigate(layout === "split" ? "chat" : "split", view)}
        >
          <Columns2 size={16} />
        </button>
      </nav>
      <main className="ink-work">
        <section className="ink-conversation" aria-label="Project chat">
          {chat}
        </section>
        <section className="ink-stage" aria-label="Project inspector">
          <header>
            <h2>{tabs.find(([id]) => id === view)?.[2]}</h2>
            {view === "preview" && preview.ready && (
              <>
                <div role="group" aria-label="Preview size">
                  {(
                    [
                      ["desktop", Monitor],
                      ["tablet", Tablet],
                      ["mobile", Smartphone],
                    ] as const
                  ).map(([size, Icon]) => (
                    <button
                      type="button"
                      key={size}
                      title={size + " preview"}
                      aria-label={size + " preview"}
                      aria-pressed={device === size}
                      onClick={() => setDevice(size)}
                    >
                      <Icon />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  title="Select a preview element to edit"
                  aria-label="X-Ray"
                  aria-pressed={xray}
                  onClick={toggleXray}
                >
                  <Crosshair />
                  <span>X-Ray</span>
                </button>
              </>
            )}
            {download && (
              <button
                type="button"
                aria-label={files.length > 1 ? "Download project ZIP" : "Download HTML"}
                title={files.length > 1 ? "Download project ZIP" : "Download index.html"}
                onClick={download}
              >
                <Download />
              </button>
            )}
            {preview.published && (
              <a
                href={preview.published}
                title="Open published site"
                aria-label="Open published site"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink />
              </a>
            )}
            <button
              type="button"
              aria-label={full ? "Exit full screen" : "Full screen"}
              title={full ? "Exit full screen" : "Full screen"}
              onClick={() => setFull(!full)}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          </header>
          {view === "preview" && preview.ready && preview.src && pages.length > 0 && (
            <label className="ink-page-bar">
              <span>
                Project pages <small>{pages.length}</small>
              </span>
              <select
                aria-label="Preview page route"
                value={page}
                onChange={(e) => {
                  setDisplayedPage(null);
                  setChosenPage((previous) => ({
                    route: e.target.value,
                    sequence: previous.sequence + 1,
                  }));
                }}
              >
                {pages.map((item) => (
                  <option key={item.route} value={item.route}>
                    {item.route} — {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {view === "activity" && <ActivityLog activity={activity} busy={busy} parts={parts} />}
          {view === "code" && <SourceBrowser files={files} />}
          {/* Keep the same frame when inspecting a file or run. Navigation and
              unsent form fields in the preview survive until the source changes. */}
          {preview.ready ? (
            <div hidden={view !== "preview"} className="ink-viewer" data-device={device}>
              <iframe
                key={chosenPage.sequence}
                ref={preview.frame}
                title="Live preview"
                src={pageSrc}
                referrerPolicy="no-referrer"
                srcDoc={preview.doc}
                sandbox="allow-scripts allow-forms allow-modals"
              />
            </div>
          ) : (
            view === "preview" && (
              <div className="ink-empty">
                {busy && layout !== "split" && <Pulse />}
                {preview.pending
                  ? "Preparing your private draft…"
                  : busy
                    ? "Waiting for a verified preview."
                    : "Your preview will appear after a successful build."}
                <button type="button" onClick={() => navigate("chat", view)}>
                  Return to chat
                </button>
              </div>
            )
          )}
        </section>
      </main>
      {dialogs}
    </div>
  );
}
