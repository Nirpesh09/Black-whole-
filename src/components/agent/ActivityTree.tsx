import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, Check, ChevronDown, ChevronRight } from "lucide-react";
import { PHASE_HUE } from "@/lib/agent-phase";
import {
  asText,
  buildTree,
  type ActivityStep,
  type PhaseGroup,
  type TreeNode,
} from "./activity";

function NodeGlyph({ step, hue, reduce }: { step: ActivityStep; hue: string; reduce: boolean }) {
  if (step.status === "done") return <Check className="h-3.5 w-3.5 text-success" />;
  if (step.status === "error") return <AlertTriangle className="h-3.5 w-3.5 text-destructive" />;
  return (
    <motion.span
      className="h-2 w-2 rounded-full"
      style={{ backgroundColor: hue }}
      animate={reduce ? undefined : { opacity: [0.35, 1, 0.35], scale: [0.8, 1.2, 0.8] }}
      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

function nodeStatus(node: TreeNode): ActivityStep["status"] {
  if (node.step.status === "running" || node.children.some((child) => nodeStatus(child) === "running")) return "running";
  if (node.step.status === "error" || node.children.some((child) => nodeStatus(child) === "error")) return "error";
  return "done";
}

function hasRunning(node: TreeNode) {
  return nodeStatus(node) === "running";
}

function PhaseRows({
  group,
  openNodes,
  setOpenNodes,
  compact,
  reduce,
}: {
  group: PhaseGroup;
  openNodes: Set<string>;
  setOpenNodes: (next: Set<string>) => void;
  compact: boolean;
  reduce: boolean;
}) {
  const hue = group.phase === "other" ? "var(--primary)" : PHASE_HUE[group.phase];
  const renderNode = (node: TreeNode, depth: number): ReactNode => {
    const expandable = node.children.length > 0 || node.step.input !== undefined || node.step.output !== undefined || !!node.step.error;
    const runningChild = node.children.some(hasRunning);
    const open = openNodes.has(node.step.key) || runningChild;
    return (
      <motion.div
        key={node.step.key}
        layout
        initial={reduce ? false : { opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        className={depth > 0 ? "ml-[7px] border-l border-border/60 pl-4" : ""}
      >
        <button
          type="button"
          disabled={!expandable}
          onClick={() => {
            const updated = new Set(openNodes);
            if (updated.has(node.step.key)) updated.delete(node.step.key);
            else updated.add(node.step.key);
            setOpenNodes(updated);
          }}
          className={`group flex w-full items-start gap-2 rounded-md py-1 text-left text-xs ${
            node.step.status === "running" ? "text-foreground" : "text-muted-foreground"
          }`}
          style={node.step.status === "running" ? { textShadow: `0 0 12px ${hue}88` } : undefined}
        >
          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center">
            {expandable ? (
              open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />
            ) : null}
          </span>
          <span className="mt-1 grid h-3 w-3 shrink-0 place-items-center">
            <NodeGlyph step={node.step} hue={hue} reduce={reduce} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{node.step.label}</span>
            {node.step.detail && <span className="block truncate text-[11px] text-muted-foreground/70">{node.step.detail}</span>}
          </span>
          {node.step.ts && (
            <span className="hidden shrink-0 tabular-nums text-[10px] text-muted-foreground/60 group-hover:inline">
              {new Date(node.step.ts).toLocaleTimeString()}
            </span>
          )}
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              {node.step.input !== undefined || node.step.output !== undefined || node.step.error ? (
                <pre className="mb-1 ml-11 max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background/60 p-2 font-mono text-[10px] text-muted-foreground">
                  {node.step.input !== undefined ? `input\n${asText(node.step.input, 800)}\n\n` : ""}
                  {node.step.output !== undefined ? `output\n${asText(node.step.output)}` : ""}
                  {node.step.error ? `\nerror\n${node.step.error}` : ""}
                </pre>
              ) : null}
              {node.children.map((child) => renderNode(child, depth + 1))}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  };
  const nodes = compact ? group.nodes.slice(-5) : group.nodes;
  return <div className="space-y-0.5">{nodes.map((node) => renderNode(node, 0))}</div>;
}

export function ActivityTree({ steps, live, compact = false }: { steps: ActivityStep[]; live: boolean; compact?: boolean }) {
  const groups = useMemo(() => buildTree(steps), [steps]);
  const [openPhases, setOpenPhases] = useState<Set<string>>(() => {
    const running = groups.find((group) => group.status === "running");
    const last = groups[groups.length - 1];
    return new Set([running?.phase ?? "", last?.phase ?? ""].filter(Boolean));
  });
  const [openNodes, setOpenNodes] = useState<Set<string>>(new Set());
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    const running = groups.find((group) => group.status === "running");
    if (running) setOpenPhases((current) => new Set(current).add(running.phase));
  }, [groups]);

  const anyRunning = groups.some((group) => group.status === "running");
  return (
    <div className="space-y-2">
      {groups.map((group) => {
        const hue = group.phase === "other" ? "var(--primary)" : PHASE_HUE[group.phase];
        const open = compact
          ? group.status === "running" || (!anyRunning && group === groups[groups.length - 1])
          : openPhases.has(group.phase);
        return (
          <div key={group.phase} className="rounded-lg border border-border/50 bg-background/20 px-2 py-1.5">
            <button
              type="button"
              onClick={() => setOpenPhases((current) => {
                const next = new Set(current);
                if (next.has(group.phase)) next.delete(group.phase);
                else next.add(group.phase);
                return next;
              })}
              className="flex w-full items-center gap-2 text-left text-[11px] font-medium"
              style={{ color: hue }}
            >
              <motion.span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: hue }}
                animate={group.status === "running" && !reduce ? {
                  opacity: [0.35, 1, 0.35],
                  scale: [0.85, 1.25, 0.85],
                  boxShadow: [`0 0 0px ${hue}`, `0 0 14px ${hue}`, `0 0 0px ${hue}`],
                } : undefined}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
              />
              <span className="flex-1">{group.label}</span>
              <span className="rounded-full border border-current/30 px-1.5 py-0.5 text-[10px] tabular-nums">{group.count}</span>
              {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            <AnimatePresence initial={false}>
              {open && (
                <motion.div initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-1 overflow-hidden">
                  <PhaseRows group={group} openNodes={openNodes} setOpenNodes={setOpenNodes} compact={compact} reduce={reduce} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
      {!groups.length && !live && <p className="text-muted-foreground">Nothing here yet.</p>}
    </div>
  );
}
