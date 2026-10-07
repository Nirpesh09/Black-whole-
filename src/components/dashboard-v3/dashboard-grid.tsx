import { DashboardStats, type Stat } from "./stats";
import { BuildActivityAreaChart } from "./build-activity-chart";
import { WeekdayRhythmChart } from "./weekday-rhythm-chart";
import { ProjectMixChart, type ProjectMixDatum } from "./project-mix-chart";
import { QuickActions } from "./quick-actions";
import { RecentProjects, type RecentProject } from "./recent-projects";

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
      <BuildActivityAreaChart timestamps={buildTimestamps} />
      <WeekdayRhythmChart timestamps={buildTimestamps} />
      <ProjectMixChart data={projectMix} />
      <QuickActions onNewProject={onNewProject} />
      {projectsLoading ? null : <RecentProjects projects={projects} />}
    </div>
  );
}
