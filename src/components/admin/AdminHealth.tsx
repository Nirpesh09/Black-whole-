import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getSystemHealth, getUserDetail, getPoolHealth } from "@/lib/admin-health.functions";
import { useState } from "react";
import { listUsers } from "@/lib/admin.functions";
import { Input } from "@/components/ui/input";

const BORDER = "#E5E5E0";

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border bg-white p-4 ${className}`} style={{ borderColor: BORDER }}>
      {children}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-xs font-medium" style={{ color: "#6B6B6B" }}>
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums" style={{ color: "#1A1A1A" }}>
        {value}
      </p>
      {hint && (
        <p className="mt-0.5 text-[11px]" style={{ color: "#9A9A94" }}>
          {hint}
        </p>
      )}
    </Card>
  );
}

const pct = (v: number | null) => (v === null ? "no data" : `${v}%`);

/** Shared AI pools: configuration + router cooldown, straight from the server. */
function PoolHealthCard() {
  const fn = useServerFn(getPoolHealth);
  const { data } = useQuery({
    queryKey: ["poolHealth"],
    queryFn: () => fn(),
    refetchInterval: 15_000,
  });
  return (
    <Card>
      <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
        AI pools
      </p>
      {!data ? (
        <p className="text-sm" style={{ color: "#6B6B6B" }}>
          Reading pool status…
        </p>
      ) : (
        <div className="space-y-1.5">
          {data.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-sm">
              <span style={{ color: "#1A1A1A" }}>{p.label}</span>
              <span style={{ color: "#6B6B6B" }}>
                {!p.configured
                  ? "not configured"
                  : p.coolingDown
                    ? "cooling down"
                    : "active"}
                {p.note ? ` · ${p.note}` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** F2 — live health. Refetches every 15s; every figure is a real aggregate. */
export function HealthTab() {
  const fn = useServerFn(getSystemHealth);
  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["systemHealth"],
    queryFn: () => fn(),
    refetchInterval: 15_000,
  });

  if (isLoading) return <p className="text-sm text-[#6B6B6B]">Reading live system data…</p>;
  if (!data) return <p className="text-sm text-[#6B6B6B]">Health data unavailable.</p>;

  return (
    <div className="space-y-4">
      <p className="text-xs" style={{ color: "#9A9A94" }}>
        Live · updated {new Date(dataUpdatedAt).toLocaleTimeString()} · refreshes every 15s
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active now" value={String(data.activeNow)} hint="last 15 minutes" />
        <Stat label="Active today" value={String(data.activeToday)} hint="unique users, 24h" />
        <Stat label="Signups today" value={String(data.signupsToday)} />
        <Stat label="Signups this week" value={String(data.signupsWeek)} />
        <Stat label="Total users" value={String(data.totalUsers)} hint={`${data.proUsers} on a paid plan`} />
        <Stat label="Projects" value={String(data.projects)} hint={`${data.builtProjects} built`} />
        <Stat label="Build success" value={pct(data.buildSuccessRate)} hint="built vs failed" />
        <Stat
          label="Average build"
          value={data.avgBuildSeconds === null ? "no data" : `${data.avgBuildSeconds}s`}
        />
        <Stat label="Published" value={String(data.publishedProjects)} />
        <Stat
          label="Vercel success"
          value={pct(data.vercelSuccessRate)}
          hint={`${data.vercelAttempts} attempt(s)`}
        />
        <Stat label="AI error rate" value={pct(data.aiErrorRate)} hint={`${data.aiCalls24h} calls, 24h`} />
      </div>

      <PoolHealthCard />

      <Card>
        <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
          Database row counts
        </p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {data.rows.map((r) => (
            <div key={r.table} className="flex justify-between text-sm">
              <span style={{ color: "#6B6B6B" }}>{r.table}</span>
              <span className="tabular-nums" style={{ color: "#1A1A1A" }}>
                {r.count}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** F1 — real per-user detail view. */
export function UserDetailTab() {
  const listFn = useServerFn(listUsers);
  const detailFn = useServerFn(getUserDetail);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const { data: users } = useQuery({
    queryKey: ["adminUsers", search],
    queryFn: () => listFn({ data: { search } }),
  });
  const { data: detail } = useQuery({
    queryKey: ["userDetail", selected],
    queryFn: () => detailFn({ data: { userId: selected! } }),
    enabled: !!selected,
  });

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <Card className="max-h-[70vh] overflow-auto">
        <Input
          placeholder="Search users…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mb-2"
        />
        <div className="space-y-1">
          {(users ?? []).slice(0, 100).map((u) => (
            <button
              key={u.id}
              onClick={() => setSelected(u.id)}
              className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm transition"
              style={
                selected === u.id
                  ? { background: "#EEF0FF", color: "#3730A3" }
                  : { color: "#4B4B4B" }
              }
            >
              {u.email}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        {!selected && <p className="text-sm text-[#6B6B6B]">Select a user to see their real record.</p>}
        {detail && (
          <>
            <Card>
              <p className="text-base font-semibold" style={{ color: "#1A1A1A" }}>
                {detail.displayName ?? detail.email}
              </p>
              <p className="text-xs" style={{ color: "#6B6B6B" }}>
                {detail.email}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
                <Field label="Signed up" value={detail.createdAt?.slice(0, 10) ?? "—"} />
                <Field
                  label="Last active"
                  value={detail.lastActive ? new Date(detail.lastActive).toLocaleString() : "—"}
                />
                <Field label="Tier" value={detail.plan} />
                <Field label="Credits" value={String(detail.credits)} />
                <Field label="Projects" value={String(detail.projects)} />
                <Field label="Checkpoints" value={String(detail.checkpoints)} />
                <Field label="Referral source" value={detail.referralSource ?? "—"} />
              </div>
            </Card>

            <Card>
              <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
                Devices seen
              </p>
              {detail.devices.length === 0 ? (
                <p className="text-sm" style={{ color: "#9A9A94" }}>
                  No recorded devices.
                </p>
              ) : (
                detail.devices.map((d, i) => (
                  <p key={i} className="truncate text-xs" style={{ color: "#6B6B6B" }}>
                    {new Date(d.at).toLocaleString()} · {d.country ?? "unknown"} · {d.ip} ·{" "}
                    {d.label ?? "unknown browser"}
                  </p>
                ))
              )}
            </Card>

            <Card>
              <p className="mb-2 text-sm font-semibold" style={{ color: "#1A1A1A" }}>
                Recent activity
              </p>
              {detail.timeline.length === 0 ? (
                <p className="text-sm" style={{ color: "#9A9A94" }}>
                  No recorded activity.
                </p>
              ) : (
                <div className="max-h-72 space-y-1 overflow-auto">
                  {detail.timeline.map((t, i) => (
                    <p key={i} className="truncate text-xs" style={{ color: "#6B6B6B" }}>
                      <span className="tabular-nums">{new Date(t.at).toLocaleString()}</span> ·{" "}
                      <span style={{ color: "#1A1A1A" }}>{t.type}</span>
                      {t.target ? ` · ${t.target}` : ""}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px]" style={{ color: "#9A9A94" }}>
        {label}
      </p>
      <p className="truncate text-sm" style={{ color: "#1A1A1A" }}>
        {value}
      </p>
    </div>
  );
}
