import { z } from "zod";

export const taskIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i);
const taskInputSchema = z.object({
  id: taskIdSchema.optional(),
  title: z.string().trim().min(1).max(140),
  status: z.enum(["pending", "running", "done", "failed", "skipped"]),
  note: z.string().max(200).nullish(),
  dependsOn: z.array(taskIdSchema).max(19).optional(),
});
export const taskListSchema = z.array(taskInputSchema).min(1).max(20);

type TaskInput = z.infer<typeof taskInputSchema>;
export type RunTask = TaskInput & { id: string; dependsOn: string[] };

export function updateTaskGraph(input: TaskInput[], previous: RunTask[] = []) {
  const assigned = new Set(input.flatMap((task) => (task.id ? [task.id] : [])));
  const tasks = input.map((task): RunTask => {
    const id =
      task.id ??
      previous.find((old) => old.title === task.title && !assigned.has(old.id))?.id ??
      crypto.randomUUID();
    assigned.add(id);
    const old = previous.find((item) => item.id === id);
    return { ...task, id, dependsOn: [...new Set(task.dependsOn ?? old?.dependsOn ?? [])] };
  });
  const byId = new Map(tasks.map((task) => [task.id, task]));
  if (byId.size !== tasks.length) return { error: "Task IDs must be unique." } as const;
  if (previous.some((task) => !byId.has(task.id))) {
    return {
      error: "Retain existing task IDs. Mark work that is no longer needed as skipped.",
    } as const;
  }

  for (const task of tasks) {
    if (task.dependsOn.some((id) => !byId.has(id))) {
      return { error: `${task.id} depends on an unknown task ID.` } as const;
    }
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function hasCycle(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    if (byId.get(id)!.dependsOn.some(hasCycle)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  }
  for (const task of tasks) {
    if (hasCycle(task.id)) return { error: "Task dependencies contain a cycle." } as const;
    if (task.status === "running" || task.status === "done") {
      const blockers = task.dependsOn.filter((id) => byId.get(id)?.status !== "done");
      if (blockers.length) {
        return { error: `${task.id} is waiting for ${blockers.join(", ")}.` } as const;
      }
    }
  }
  return { tasks } as const;
}

export function restoreTaskGraph(value: unknown): RunTask[] {
  const result = taskListSchema.safeParse(value);
  if (!result.success) return [];
  const graph = updateTaskGraph(result.data);
  return graph.tasks ?? [];
}

export function taskWriteBlocker(tasks: RunTask[]): string | null {
  if (!tasks.length) return null;
  return tasks.filter((task) => task.status === "running").length === 1
    ? null
    : "Mark exactly one ready task as running with update_tasks before writing project files.";
}
