import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  Globe,
  PackagePlus,
  Sparkles,
  Users,
} from "lucide-react";

const actions = [
  {
    title: "New project",
    description: "Describe it, we build it.",
    to: "/dashboard",
    icon: <PackagePlus aria-hidden="true" />,
  },
  {
    title: "All projects",
    description: "Browse every workspace.",
    to: "/projects",
    icon: <Sparkles aria-hidden="true" />,
  },
  {
    title: "Published sites",
    description: "See what's live on the web.",
    to: "/projects",
    icon: <Globe aria-hidden="true" />,
  },
  {
    title: "Invite friends",
    description: "Earn credits per signup.",
    to: "/profile",
    icon: <Users aria-hidden="true" />,
  },
] as const;

export function QuickActions({ onNewProject }: { onNewProject?: () => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
        <CardDescription>Shortcuts to common destinations.</CardDescription>
      </CardHeader>
      <CardContent>
        <ItemGroup className="gap-0">
          {actions.map((a) => (
            <Item
              asChild
              key={a.title}
              size="sm"
              onClick={a.title === "New project" ? onNewProject : undefined}
            >
              <Link to={a.to}>
                <ItemMedia variant="icon">{a.icon}</ItemMedia>
                <ItemContent>
                  <ItemTitle>{a.title}</ItemTitle>
                  <ItemDescription className="line-clamp-1">
                    {a.description}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </ItemActions>
              </Link>
            </Item>
          ))}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}
