import { DashboardStats, type Stat } from "./stats";
import { BuildActivityAreaChart } from "./build-activity-chart";
import { WeekdayRhythmChart } from "./weekday-rhythm-chart";
import { ProjectMixChart, type ProjectMixDatum } from "./project-mix-chart";
import { QuickActions } from "./quick-actions";
import { RecentProjects, type RecentProject } from "./recent-projects";
import { FadeIn } from "@/components/animations";

export type DashboardGridProps = {
  stats: Stat[];
  buildTimestamps: string[];
  projectMix: ProjectMixDatum[];
  projects: RecentProject[];
  onNewProject?: () => void;
  projectsLoading?: boolean;
};

export function DashboardGrid({
  stats,
  buildTimestamps,
  projectMix,
  projects,
  onNewProject,
  projectsLoading,
}: DashboardGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      <DashboardStats stats={stats} />
      <FadeIn delay={0.25}><BuildActivityAreaChart timestamps={buildTimestamps} /></FadeIn>
      <FadeIn delay={0.32}><WeekdayRhythmChart timestamps={buildTimestamps} /></FadeIn>
      <FadeIn delay={0.39}><ProjectMixChart data={projectMix} /></FadeIn>
      <FadeIn delay={0.46}><QuickActions onNewProject={onNewProject} /></FadeIn>
      {projectsLoading ? null : <FadeIn delay={0.5}><RecentProjects projects={projects} /></FadeIn>}
    </div>
  );
}
