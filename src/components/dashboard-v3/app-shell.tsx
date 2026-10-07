import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";
import type { RecentProject } from "./recent-projects";

export function AppShell({
  children,
  onNewProject,
  recentProjects,
}: {
  children: React.ReactNode;
  onNewProject?: () => void;
  recentProjects?: RecentProject[];
}) {
  return (
    <SidebarProvider>
      <AppSidebar onNewProject={onNewProject} recentProjects={recentProjects} />
      <SidebarInset className="gap-0 p-4 md:p-6">
        <AppHeader />
        <div className="flex flex-1 flex-col gap-4">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
