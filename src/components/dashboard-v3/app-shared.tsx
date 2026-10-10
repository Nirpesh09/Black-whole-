import type { ReactNode } from "react";
import {
  Bot,
  Command,
  Files,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  Link2,
  Settings,
  User,
  Brain,
  BookOpen,
  Flag,
} from "lucide-react";

export type NavItem = {
  title: string;
  path: string;
  icon: ReactNode;
  isActive?: boolean;
};

export type SidebarNavGroup = {
  label?: string;
  items: NavItem[];
};

/** Static config — `isActive` is resolved per-route at render time. */
export const navGroups: SidebarNavGroup[] = [
  {
    label: "Studio",
    items: [
      { title: "Dashboard", path: "/dashboard", icon: <LayoutDashboard aria-hidden="true" /> },
      { title: "Projects", path: "/projects", icon: <FolderOpen aria-hidden="true" /> },
    ],
  },
  {
    label: "Agent",
    items: [
      { title: "Chat", path: "/agent", icon: <Bot aria-hidden="true" /> },
      { title: "Commands", path: "/agent/commands", icon: <Command aria-hidden="true" /> },
      { title: "Files", path: "/agent/files", icon: <Files aria-hidden="true" /> },
      { title: "Memory", path: "/agent/memory", icon: <Brain aria-hidden="true" /> },
      { title: "Connectors", path: "/agent/connectors", icon: <Link2 aria-hidden="true" /> },
    ],
  },
  {
    label: "Account",
    items: [
      { title: "Usage", path: "/usage", icon: <Gauge aria-hidden="true" /> },
      { title: "Profile", path: "/profile", icon: <User aria-hidden="true" /> },
      { title: "Settings", path: "/settings", icon: <Settings aria-hidden="true" /> },
    ],
  },
  {
    label: "Resources",
    items: [
      { title: "Docs", path: "/docs", icon: <BookOpen aria-hidden="true" /> },
      { title: "Report an issue", path: "/issue", icon: <Flag aria-hidden="true" /> },
      { title: "Issue reports", path: "/admin/issues", icon: <Flag aria-hidden="true" /> },
    ],
  },
];

export function findActiveNavItem(
  pathname: string
): NavItem | undefined {
  const all = navGroups.flatMap((g) => g.items);
  return all.find((item) =>
    item.path === "/agent"
      ? pathname === "/agent" || (pathname.startsWith("/agent") && !all.some((i) => i.path === pathname))
      : pathname === item.path || pathname.startsWith(`${item.path}/`)
  );
}
