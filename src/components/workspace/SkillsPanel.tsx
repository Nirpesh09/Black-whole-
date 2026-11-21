import { useState } from "react";
import { Search, BookOpen, ChevronDown } from "lucide-react";
import { NORMAL_SKILLBOOK, CATEGORY_LABEL, type SkillCategory } from "@/lib/agent-skillbook";

export function SkillsPanel() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SkillCategory | "all">("all");
  const skills = NORMAL_SKILLBOOK.filter(
    (skill) =>
      (category === "all" || category === skill.category) &&
      `${skill.name} ${skill.teaches} ${CATEGORY_LABEL[skill.category]}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="studio-skills" aria-labelledby="skills-title">
      <div className="mb-6">
        <h2 id="skills-title" className="text-2xl font-semibold tracking-tight">
          Your agent’s skills
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">
          Your agent selects relevant methods from this library as it works. Each skill includes a
          process and a standard for verifying the result.{" "}
          <a href="/docs/agent-commands#mission-control" className="text-violet-300 underline">
            Read the capability guide
          </a>
        </p>
      </div>
      <label className="mb-6 flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
        <Search className="h-4 w-4 text-zinc-400" aria-hidden="true" />
        <input
          aria-label="Search agent skills"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search skills…"
          className="w-full bg-transparent text-sm outline-none"
        />
      </label>
      <div role="group" aria-label="Skill category" className="mb-4 flex flex-wrap gap-2">
        {(["all", ...Object.keys(CATEGORY_LABEL)] as Array<SkillCategory | "all">).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === category}
            className="rounded-full border border-white/15 px-3 py-1.5 text-xs aria-pressed:border-violet-400 aria-pressed:bg-violet-400/15"
            onClick={() => setCategory(value)}
          >
            {value === "all" ? "All skills" : CATEGORY_LABEL[value]}
          </button>
        ))}
      </div>
      <p role="status" className="mb-3 text-xs text-zinc-400">
        {skills.length} skills available
      </p>
      <div className="grid gap-3">
        {skills.map((skill) => (
          <details
            key={skill.id}
            className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
          >
            <summary className="flex cursor-pointer list-none items-start gap-3 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <BookOpen className="mt-1 h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
              <span className="flex-1">
                <span className="block text-sm font-medium">{skill.name}</span>
                <span className="mt-1 block text-xs text-zinc-500">
                  {CATEGORY_LABEL[skill.category]}
                </span>
                <span className="mt-2 block text-sm leading-6 text-zinc-400">{skill.teaches}</span>
              </span>
              <ChevronDown className="mt-1 h-4 w-4 text-zinc-500" aria-hidden="true" />
            </summary>
            <ol className="ml-7 mt-4 list-decimal space-y-2 pl-4 text-sm leading-6 text-zinc-300">
              {skill.method.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="ml-7 mt-4 border-t border-white/10 pt-3 text-sm leading-6 text-cyan-200">
              {skill.proof}
            </p>
          </details>
        ))}
      </div>
      {skills.length === 0 && (
        <p className="py-10 text-center text-sm text-zinc-400">
          No matching skills. Try design, testing, or deployment.
        </p>
      )}
    </section>
  );
}
