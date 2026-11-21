import { useEffect, useState } from "react";
import { Command as CommandIcon, Download, WandSparkles } from "lucide-react";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const WORKFLOWS = [
  {
    name: "Plan the next feature",
    prompt:
      "Inspect this project and help me plan the next feature. Summarize the existing architecture, ask for the feature requirements that are missing, and propose concrete implementation steps and acceptance criteria. Do not edit files until I approve the plan.",
  },
  {
    name: "Diagnose and fix bugs",
    prompt:
      "Inspect the current project and run the available checks. Reproduce any failures before changing code, fix their root causes, then rerun the relevant checks. Report the evidence and any remaining failures.",
  },
  {
    name: "Review accessibility",
    prompt:
      "Audit this project's keyboard navigation, focus management, form labels, contrast, semantic structure, and reduced-motion behavior. Fix the issues you can verify and report what was tested and what still needs manual review.",
  },
  {
    name: "Improve mobile experience",
    prompt:
      "Inspect the current project at narrow, tablet, and desktop sizes. Fix overflow, unreadable text, awkward navigation, and touch targets. Preserve existing functionality and verify the primary user flow at each size.",
  },
  {
    name: "Review security",
    prompt:
      "Review this project's authentication, authorization, input validation, secret handling, and dependencies. Use available evidence to prioritize findings. Fix confirmed issues within the project, verify the fixes, and request approval before destructive data or permission changes.",
  },
  {
    name: "Improve performance",
    prompt:
      "Measure this project's performance using the available tools. Identify the largest demonstrated bottlenecks, improve them, and compare results. Check images, loading behavior, bundle size, and rendering. Clearly distinguish measured results from recommendations.",
  },
  {
    name: "Prepare for release",
    prompt:
      "Review this project for release readiness. Run available build, type, lint, and functional checks. Inspect error and empty states, mobile behavior, accessibility, and configuration requirements. Fix verified blockers and give a concise release report with passed, failed, and unverified checks. Wait for my explicit approval before publishing.",
  },
  {
    name: "Add tests for critical flows",
    prompt:
      "Inspect the project and its existing test framework. Identify its most important user flows, add meaningful regression tests using the existing tools, run them, and fix confirmed failures. Explain the scenarios covered and any gaps that remain.",
  },
];

export function WorkspaceActions({
  busy,
  onDraft,
  onExport,
}: {
  busy: boolean;
  onDraft: (text: string) => void;
  onExport: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-3 pb-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
          <CommandIcon className="h-3.5 w-3.5" /> Actions{" "}
          <kbd className="ml-1 text-[10px] text-muted-foreground">Ctrl / ⌘ K</kbd>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onExport}
          disabled={busy}
          title="Download conversation as Markdown"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export chat</span>
        </Button>
      </div>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Workspace actions</DialogTitle>
        <DialogDescription className="sr-only">
          Choose a workflow to draft a request. Review and send it from the message composer.
        </DialogDescription>
        <CommandInput placeholder="Find a workflow…" />
        <CommandList>
          <CommandEmpty>No matching workflows.</CommandEmpty>
          <CommandGroup heading="Draft a request">
            {WORKFLOWS.map((workflow) => (
              <CommandItem
                key={workflow.name}
                value={workflow.name}
                disabled={busy}
                onSelect={() => {
                  onDraft(workflow.prompt);
                  setOpen(false);
                }}
              >
                <WandSparkles className="mr-2 h-4 w-4" />
                {workflow.name}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
        {busy && (
          <p role="status" className="px-4 py-3 text-xs text-muted-foreground">
            Workflows become available when the current run finishes.
          </p>
        )}
      </CommandDialog>
    </>
  );
}
