import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, FileCode2, GitCommitHorizontal, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepReasoning } from "./StepReasoning";
import { ActivityTree } from "./ActivityTree";
import { summaryLine, type Activity, type ActivityStep } from "./activity";

type Tab = "steps" | "tasks" | "files" | "commands" | "changes";

function Status({ status }: { status: ActivityStep["status"] }) {
  if (status === "running") return <Loader2 className="h-4 w-4 animate-spin text-primary motion-reduce:animate-none" aria-label="In progress" />;
  if (status === "error") return <AlertTriangle className="h-4 w-4 text-destructive" aria-label="Failed" />;
  return <Check className="h-4 w-4 text-success" aria-label="Done" />;
}

function DetailRows({ steps }: { steps: ActivityStep[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!steps.length) return <p className="text-sm text-muted-foreground">No steps recorded yet.</p>;
  return <ol className="space-y-1">
    {steps.map((step) => {
      const canOpen = step.input !== undefined || step.output !== undefined || !!step.error;
      const open = expanded === step.key;
      return <li key={step.key} className="border-b border-border/50 py-2">
        <Button type="button" variant="ghost" disabled={!canOpen} aria-expanded={canOpen} onClick={() => setExpanded(open ? null : step.key)} className="h-auto w-full justify-start gap-3 whitespace-normal px-1 py-1 text-left disabled:opacity-100">
          <Status status={step.status} />
          <span className="min-w-0 flex-1 text-foreground"><span className="block break-words text-sm font-medium">{step.label}</span>
            {step.detail && <span className="block break-words text-xs text-muted-foreground">{step.detail}</span>}
            {step.error && <span className="block break-words text-xs text-destructive">{step.error}</span>}
          </span>
          {step.ts && <time className="hidden shrink-0 text-[10px] tabular-nums text-muted-foreground sm:block">{new Date(step.ts).toLocaleTimeString()}</time>}
          {canOpen && <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />}
        </Button>
        {open && canOpen && <div className="mt-2 min-w-0 overflow-auto rounded-md border border-border bg-background p-3"><StepReasoning step={step} /></div>}
      </li>;
    })}
  </ol>;
}

/** Live, inspectable work. All labels, statuses, commands and file changes come from streamed events. */
export function ActivityPanel({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("steps");
  const [openDiff, setOpenDiff] = useState<string | null>(null);
  const commands = activity.steps.filter((s) => s.kind === "tool" && /command/i.test(s.label));
  const files = [...new Map(activity.files.map((file) => [file.path, file])).values()];
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "steps", label: "Steps", count: activity.steps.length },
    { key: "tasks", label: "Tasks", count: activity.tasks.length },
    { key: "files", label: "Files", count: files.length },
    { key: "commands", label: "Commands", count: commands.length },
    { key: "changes", label: "Changes", count: activity.diffs.length },
  ];
  const current = [...activity.steps].reverse().find((s) => s.status === "running");

  return <div className="flex h-full min-h-0 flex-col bg-card text-foreground">
    <header className={`relative shrink-0 border-b border-border px-4 py-4 ${activity.running ? "agent-breathe" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-base font-semibold">Agent activity</p>
          <p aria-live="polite" className="mt-1 break-words text-xs text-muted-foreground">{current ? `${current.label}${current.detail ? ` · ${current.detail}` : ""}` : summaryLine(activity)}</p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Back to preview" title="Back to preview"><X className="h-4 w-4" /></Button>
      </div>
      {activity.running && <div aria-hidden className="agent-sheen pointer-events-none absolute inset-0" />}
    </header>
    <nav aria-label="Activity details" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-3 py-2">
      {tabs.map(({ key, label, count }) => <Button key={key} type="button" variant={tab === key ? "secondary" : "ghost"} size="sm" aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)} className="shrink-0 gap-1.5 text-xs">{label}<span className="tabular-nums text-muted-foreground">{count}</span></Button>)}
    </nav>
    <div className="workspace-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
      {tab === "steps" && <ActivityTree steps={activity.steps} live={activity.running} />}
      {tab === "tasks" && (activity.tasks.length ? <ol className="space-y-3">{activity.tasks.map((task, i) => <li key={`${i}-${task.title}`} className="flex items-start gap-3 text-sm"><Status status={task.status === "failed" ? "error" : task.status === "done" || task.status === "skipped" ? "done" : "running"} /><span className="min-w-0 flex-1 break-words">{task.title}{task.note && <span className="block text-xs text-muted-foreground">{task.note}</span>}</span><span className="text-xs text-muted-foreground">{task.status}</span></li>)}</ol> : <p className="text-sm text-muted-foreground">No task list recorded yet.</p>)}
      {tab === "files" && (files.length ? <ul className="space-y-2">{files.map((file) => <li key={file.path} className="flex min-w-0 items-center gap-2 border-b border-border/50 py-2 text-sm"><FileCode2 className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 break-all font-mono text-xs">{file.path}</span><span className="shrink-0 text-xs text-muted-foreground">{(file.bytes / 1024).toFixed(1)} KB</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No file changes recorded yet.</p>)}
      {tab === "commands" && <DetailRows steps={commands} />}
      {tab === "changes" && (activity.diffs.length ? <div className="space-y-2">{activity.diffs.map((diff) => <div key={diff.path} className="overflow-hidden rounded-md border border-border"><Button type="button" variant="ghost" aria-expanded={openDiff === diff.path} onClick={() => setOpenDiff(openDiff === diff.path ? null : diff.path)} className="h-auto w-full justify-start gap-2 rounded-none px-3 py-2 text-left"><FileCode2 className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 break-all font-mono text-xs">{diff.path}</span><span className="shrink-0 text-xs text-success">+{diff.added}</span><span className="shrink-0 text-xs text-destructive">−{diff.removed}</span><ChevronDown className={`h-4 w-4 shrink-0 ${openDiff === diff.path ? "rotate-180" : ""}`} /></Button>{openDiff === diff.path && <pre className="max-h-96 overflow-auto border-t border-border bg-background p-3 font-mono text-xs text-muted-foreground">{diff.patch}</pre>}</div>)}</div> : <p className="text-sm text-muted-foreground">No changes recorded yet.</p>)}
      {activity.checkpoint && <p className="mt-6 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><GitCommitHorizontal className="h-4 w-4 text-primary" />Checkpoint saved · {new Date(activity.checkpoint.at).toLocaleString()}</p>}
    </div>
  </div>;
}