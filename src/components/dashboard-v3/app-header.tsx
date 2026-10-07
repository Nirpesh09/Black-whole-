"use client";

import { cn } from "@/lib/utils";
import { useLocation } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppBreadcrumbs } from "./app-breadcrumbs";
import { NavUser } from "./nav-user";
import { findActiveNavItem } from "./app-shared";
import { Bell } from "lucide-react";

export function AppHeader() {
  const { pathname } = useLocation();
  const activeItem = findActiveNavItem(pathname);

  return (
    <header
      className={cn(
        "mb-4 flex items-center justify-between gap-2 px-0 md:px-0"
      )}
    >
      <div className="flex items-center gap-3">
        <SidebarTrigger aria-label="Toggle sidebar" />
        <Separator
          className="mr-2 h-4 data-[orientation=vertical]:self-center"
          orientation="vertical"
        />
        <AppBreadcrumbs page={activeItem} />
      </div>
      <div className="flex items-center gap-3">
        <Button aria-label="Notifications" size="icon" variant="ghost">
          <Bell aria-hidden="true" />
        </Button>
        <Separator
          className="h-4 data-[orientation=vertical]:self-center"
          orientation="vertical"
        />
        <NavUser />
      </div>
    </header>
  );
}
