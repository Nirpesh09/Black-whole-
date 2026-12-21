import { createFileRoute } from "@tanstack/react-router";
import { CustomerMemoryPanel } from "@/components/agent/CustomerMemoryPanel";

export const Route = createFileRoute("/_authenticated/agent/learned")({
  head: () => ({
    meta: [
      { title: "Agent memory — Black Whole" },
      { name: "description", content: "Review, edit, pause or remove preferences and project lessons for each agent." },
    ],
  }),
  component: CustomerMemoryPanel,
});
