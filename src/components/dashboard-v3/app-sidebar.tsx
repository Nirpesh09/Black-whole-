import { WarpLogo } from "@/components/WarpLogo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Plus, Search } from "lucide-react";
import { NavGroup } from "./nav-group";
import { navGroups } from "./app-shared";
import { LatestChange } from "./latest-change";
import { NavUser } from "./nav-user";
import { Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";
import type { RecentProject } from "./recent-projects";

/** Recent projects pinned in the sidebar — newest first, max 5. */
function SidebarRecentProjects({ projects }: { projects: RecentProject[] }) {
  const recent = projects.slice(0, 5);
  if (recent.length === 0) return null;
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-medium text-muted-foreground">
        <Clock className="size-3" aria-hidden />
        <span>Recent projects</span>
      </div>
      <SidebarMenu>
        {recent.map((p, i) => (
          <SidebarMenuItem key={p.id} className="bw-sidebar-item" style={{ animationDelay: `${i * 60}ms` }}>
            <SidebarMenuButton asChild tooltip={p.name}>
              <Link to="/workspace/$projectId" params={{ projectId: p.id }}>
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: p.published ? "#10b981" : "#94a3b8" }}
                  aria-hidden
                />
                <span className="truncate">{p.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}

export function AppSidebar({ onNewProject, recentProjects }: { onNewProject?: () => void; recentProjects?: RecentProject[] }) {
  return (
    <Sidebar collapsible="icon" variant="floating">
      <SidebarHeader className="h-14 justify-center">
        <SidebarMenuButton asChild>
          <a href="/">
            <WarpLogo size={26} animated={false} />
            <span className="font-medium">Black Whole</span>
          </a>
        </SidebarMenuButton>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenuItem className="flex items-center gap-2">
            <SidebarMenuButton
              className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
              tooltip="New project"
              onClick={onNewProject}
            >
              <Plus aria-hidden="true" />
              <span>New project</span>
            </SidebarMenuButton>
            <button
              aria-label="Search projects"
              className="inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground group-data-[collapsible=icon]:opacity-0"
              type="button"
            >
              <Search aria-hidden="true" className="size-4" />
              <span className="sr-only">Search projects</span>
            </button>
          </SidebarMenuItem>
        </SidebarGroup>
        {!!recentProjects?.length && <SidebarRecentProjects projects={recentProjects} />}
        {navGroups.map((group, index) => (
          <NavGroup key={`sidebar-group-${index}`} {...group} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <LatestChange />
        <SidebarMenu className="mt-2">
          <SidebarMenuItem>
            <NavUser />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
