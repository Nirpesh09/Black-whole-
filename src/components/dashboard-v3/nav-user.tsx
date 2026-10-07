"use client";

import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { Gauge, LogOut, User as UserIcon } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { cleanSignOut } from "@/lib/sign-out";

export function NavUser() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const name = me?.profile?.display_name || "Builder";
  const email =
    (me?.profile as { email?: string } | undefined)?.email ?? "Black Whole builder";
  const avatar = (me?.profile as { avatar_url?: string } | undefined)?.avatar_url ?? "";
  const plan = me?.profile?.plan ?? "free";

  async function handleSignOut() {
    await cleanSignOut(queryClient, navigate, "/");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="flex min-w-0 items-center gap-2 rounded-md p-1 text-left outline-none transition-colors hover:bg-accent hover:text-accent-foreground group-data-[collapsible=icon]:p-0"
        >
          <Avatar className="size-8 shrink-0">
            {avatar ? <AvatarImage src={avatar} /> : null}
            <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate text-sm group-data-[collapsible=icon]:hidden">
            {name}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem className="flex items-center justify-start gap-2">
          <DropdownMenuLabel className="flex items-center gap-3">
            <Avatar className="size-10">
              {avatar ? <AvatarImage src={avatar} /> : null}
              <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <span className="font-medium text-foreground">{name}</span>{" "}
              <br />
              <div className="max-w-full overflow-hidden overflow-ellipsis whitespace-nowrap text-muted-foreground text-xs">
                {email}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground capitalize">
                {plan} plan
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/profile">
              <UserIcon aria-hidden="true" />
              Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/usage">
              <Gauge aria-hidden="true" />
              Usage & credits
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="w-full cursor-pointer text-destructive focus:text-destructive"
            onSelect={(e) => {
              e.preventDefault();
              void handleSignOut();
            }}
          >
            <LogOut aria-hidden="true" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
