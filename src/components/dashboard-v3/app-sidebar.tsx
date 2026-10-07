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

export function AppSidebar({ onNewProject }: { onNewProject?: () => void }) {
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
