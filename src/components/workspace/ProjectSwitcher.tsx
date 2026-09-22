import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, MessageSquarePlus, Zap, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listProjects } from "@/lib/projects.functions";
import { useMe } from "@/hooks/use-me";

export function ProjectSwitcher({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: me } = useMe();
  const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => listProjects() });

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const balance = me?.credits?.balance ?? 0;
  const plan = me?.profile?.plan ?? "free";

  return (
    <div ref={ref} className="relative min-w-0">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((o) => !o)}
        className="h-8 min-w-0 max-w-[48vw] justify-start px-2 text-sm sm:max-w-xs"
      >
        <span className="truncate">{projectName}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="absolute left-0 top-full z-[80] mt-2 w-[min(19rem,calc(100vw-1rem))] overflow-hidden rounded-lg border border-border bg-popover shadow-elevated"
          >
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-sm">
                <Zap className="h-3.5 w-3.5 text-accent" />
                <span className="font-medium">{balance}</span>
                <span className="text-muted-foreground">credits left</span>
              </span>
              <Link
                to="/pricing"
                className="rounded-full border border-border/60 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {plan === "pro" ? "Pro plan" : "Upgrade"}
              </Link>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5 cosmic-scroll">
              <p className="px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Your projects
              </p>
              {projectsQ.data?.map((p) => (
                <Link
                  key={p.id}
                  to="/workspace/$projectId"
                  params={{ projectId: p.id }}
                  search={{}}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    p.id === projectId
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  }`}
                >
                  <span className="truncate">{p.name}</span>
                  {p.published && <span className="text-xs text-accent">●</span>}
                  {p.id === projectId && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                </Link>
              ))}
              {projectsQ.data?.length === 0 && (
                <p className="px-2.5 py-2 text-sm text-muted-foreground">No projects yet.</p>
              )}
            </div>

            <Link
              to="/"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 border-t border-border/60 px-3 py-2.5 text-sm font-medium transition-colors hover:bg-secondary"
            >
              <MessageSquarePlus className="h-4 w-4" /> New project
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
