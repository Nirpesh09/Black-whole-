import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SettingsModal } from "@/components/agent/SettingsModal";

export const Route = createFileRoute("/_authenticated/agent/settings")({
  component: SettingsRoute,
});

function SettingsRoute() {
  const navigate = useNavigate();
  return <SettingsModal onClose={() => navigate({ to: "/agent" })} />;
}
