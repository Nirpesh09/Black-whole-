import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Link, useLocation } from "@tanstack/react-router";
import type { NavItem, SidebarNavGroup } from "./app-shared";

/** Black Whole nav items are flat — each group renders as a labelled list of links. */
export function NavGroup({ label, items }: SidebarNavGroup) {
  const { pathname } = useLocation();

  const isActive = (item: NavItem) =>
    pathname === item.path || pathname.startsWith(`${item.path}/`);

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.title}>
            <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.title}>
              <Link to={item.path}>
                {item.icon}
                <span>{item.title}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
