"use client";

import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, buildIsoDate } from "./format";

export type RecentProject = {
  id: string;
  name: string;
  status: string;
  published: boolean;
  updated_at: string;
};

export function RecentProjects({ projects }: { projects: RecentProject[] }) {
  const recent = projects.slice(0, 6);

  return (
    <Card className="relative gap-0 md:col-span-2 lg:col-span-4">
      <CardHeader className="border-b">
        <CardTitle className="text-base">Recent projects</CardTitle>
        <CardDescription>Your latest workspaces, newest first.</CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {recent.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
            <p className="text-sm font-medium">No projects yet</p>
            <p className="text-xs text-muted-foreground">
              Start one and it will appear here.
            </p>
          </div>
        ) : (
          <Table>
            <TableCaption className="sr-only">
              Recent projects with status and last update.
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-6">Project</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pe-6 text-right">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recent.map((p) => (
                <TableRow className="h-12" key={p.id}>
                  <TableCell className="max-w-60 truncate ps-6 font-medium">
                    <Link
                      className="transition-colors hover:text-foreground"
                      params={{ projectId: p.id }}
                      to="/workspace/$projectId"
                    >
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        p.published
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                      }
                      variant="secondary"
                    >
                      {p.published ? "Published" : "Draft"}
                    </Badge>
                  </TableCell>
                  <TableCell className="pe-6 text-right text-muted-foreground tabular-nums">
                    {formatDate(buildIsoDate(new Date(p.updated_at)), "day-month")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <div className="flex items-center justify-center border-t py-2">
        <Button asChild size="sm" variant="ghost">
          <Link to="/projects">
            View all
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}
