import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppHeader } from "./app-header";
import { AppSidebar } from "./app-sidebar";

export function AppShell({
  children,
  onNewProject,
}: {
  children: React.ReactNode;
  onNewProject?: () => void;
}) {
  return (
    <SidebarProvider>
      <AppSidebar onNewProject={onNewProject} />
      <SidebarInset className="gap-0 p-4 md:p-6">
        <AppHeader />
        <div className="flex flex-1 flex-col gap-4">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
