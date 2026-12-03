import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, X, Mail, ChevronDown, Flag, Clock, CheckCircle2, XCircle } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { amIAdmin } from "@/lib/admin.functions";
import {
  listIssueReports,
  setIssueAdminStatus,
  emailIssueReporter,
  issueStageCounts,
  type AdminIssueReport,
} from "@/lib/admin-issues.functions";

export const Route = createFileRoute("/_authenticated/admin/issues")({
  component: AdminIssuesPage,
});

type Stage = "pending" | "confirmed" | "denied";

function StageBadge({ stage }: { stage: string }) {
  const styles: Record<string, { bg: string; color: string; label: string }> = {
    pending: { bg: "#FEF3C7", color: "#92400E", label: "Pending" },
    confirmed: { bg: "#D1FAE5", color: "#065F46", label: "Confirmed" },
    denied: { bg: "#FEE2E2", color: "#991B1B", label: "Denied" },
  };
  const s = styles[stage] ?? styles.pending;
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

function AiBadge({ verdict }: { verdict: string }) {
  const styles: Record<string, { bg: string; color: string; label: string }> = {
    verified: { bg: "#DBEAFE", color: "#1E40AF", label: "AI: Real issue" },
    rejected: { bg: "#F3F4F6", color: "#4B5563", label: "AI: Rejected" },
    pending: { bg: "#FEF3C7", color: "#92400E", label: "AI: Checking…" },
  };
  const s = styles[verdict] ?? styles.pending;
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

function ReportCard({
  report,
  onAction,
}: {
  report: AdminIssueReport;
  onAction: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [notes, setNotes] = useState("");
  const [showNotes, setShowNotes] = useState<"confirmed" | "denied" | null>(null);

  const setStatusFn = useServerFn(setIssueAdminStatus);
  const emailFn = useServerFn(emailIssueReporter);

  async function doSetStatus(status: "confirmed" | "denied") {
    setBusy(status);
    try {
      const res = (await setStatusFn({ data: { reportId: report.id, status, notes } })) as { emailed: boolean };
      toast.success(`Report ${status}${res.emailed ? " — user notified by email" : ""}`);
      setShowNotes(null);
      setNotes("");
      onAction();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update report");
    } finally {
      setBusy(null);
    }
  }

  async function doEmail() {
    if (!emailSubject.trim() || !emailMessage.trim()) {
      toast.error("Subject and message are required");
      return;
    }
    setBusy("email");
    try {
      await emailFn({ data: { reportId: report.id, subject: emailSubject.trim(), message: emailMessage.trim() } });
      toast.success("Email sent to the reporter");
      setShowEmail(false);
      setEmailSubject("");
      setEmailMessage("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send email");
    } finally {
      setBusy(null);
    }
  }

  const date = new Date(report.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  return (
    <div className="rounded-xl border bg-white p-4" style={{ borderColor: "#E5E5E0" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StageBadge stage={report.admin_status} />
            <AiBadge verdict={report.ai_verdict} />
            <span className="text-[11px]" style={{ color: "#9A9A94" }}>{date}</span>
          </div>
          <p className="mt-2 text-sm whitespace-pre-wrap" style={{ color: "#1A1A1A" }}>
            {report.description}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={{ color: "#6B6B6B" }}>
            <span>📄 <span className="font-mono">{report.page_url}</span></span>
            {report.reporter_email && <span>✉️ {report.reporter_email}</span>}
          </div>
          {report.ai_reason && (
            <p className="mt-1.5 text-[12px] italic" style={{ color: "#6B6B6B" }}>
              AI: {report.ai_reason}
            </p>
          )}
          {report.admin_notes && (
            <p className="mt-1.5 text-[12px] rounded-lg p-2" style={{ background: "#F7F7F5", color: "#4B5563" }}>
              <strong>Admin note:</strong> {report.admin_notes}
            </p>
          )}
        </div>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="rounded-lg p-1.5 shrink-0"
          style={{ color: "#6B6B6B" }}
          aria-label="Toggle details"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      </div>

      {expanded && report.auto_diagnosis && (
        <div className="mt-3 rounded-lg p-3 font-mono text-[11px]" style={{ background: "#0B0B10", color: "#A5B4FC" }}>
          {report.auto_diagnosis}
        </div>
      )}

      {/* Actions */}
      <div className="mt-3 flex flex-wrap gap-2 border-t pt-3" style={{ borderColor: "#F0F0EC" }}>
        {report.admin_status === "pending" && (
          <>
            <button
              onClick={() => setShowNotes(showNotes === "confirmed" ? null : "confirmed")}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              style={{ background: "#16A34A" }}
            >
              <Check className="h-3.5 w-3.5" /> Confirm
            </button>
            <button
              onClick={() => setShowNotes(showNotes === "denied" ? null : "denied")}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              style={{ background: "#DC2626" }}
            >
              <X className="h-3.5 w-3.5" /> Deny
            </button>
          </>
        )}
        {report.reporter_email && (
          <button
            onClick={() => setShowEmail((v) => !v)}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
            style={{ borderColor: "#6366F1", color: "#6366F1" }}
          >
            <Mail className="h-3.5 w-3.5" /> Email user
          </button>
        )}
      </div>

      {/* Confirm/Deny with notes */}
      {showNotes && (
        <div className="mt-3 rounded-lg p-3" style={{ background: "#F7F7F5" }}>
          <label className="text-xs font-semibold" style={{ color: "#4B5563" }}>
            Note to the user (optional — included in their email)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={1000}
            className="mt-1 w-full rounded-lg border p-2 text-sm"
            style={{ borderColor: "#E5E5E0" }}
            placeholder={showNotes === "confirmed" ? "e.g. Fix is in progress, expect it live tomorrow." : "e.g. Could not reproduce — please share steps."}
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => void doSetStatus(showNotes)}
              disabled={busy !== null}
              className="rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              style={{ background: showNotes === "confirmed" ? "#16A34A" : "#DC2626" }}
            >
              {busy === showNotes ? "Saving…" : `Confirm ${showNotes}`}
            </button>
            <button onClick={() => setShowNotes(null)} className="rounded-lg border px-3 py-1.5 text-xs" style={{ borderColor: "#E5E5E0", color: "#6B6B6B" }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* One-click email dialog */}
      {showEmail && (
        <div className="mt-3 rounded-lg p-3" style={{ background: "#EEF2FF", border: "1px solid #C7D2FE" }}>
          <label className="text-xs font-semibold" style={{ color: "#3730A3" }}>
            To: {report.reporter_email}
          </label>
          <input
            value={emailSubject}
            onChange={(e) => setEmailSubject(e.target.value)}
            maxLength={200}
            className="mt-2 w-full rounded-lg border p-2 text-sm"
            style={{ borderColor: "#C7D2FE" }}
            placeholder="Subject"
          />
          <textarea
            value={emailMessage}
            onChange={(e) => setEmailMessage(e.target.value)}
            rows={4}
            maxLength={5000}
            className="mt-2 w-full rounded-lg border p-2 text-sm"
            style={{ borderColor: "#C7D2FE" }}
            placeholder="Write your message to the user…"
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => void doEmail()}
              disabled={busy === "email"}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              style={{ background: "#6366F1" }}
            >
              {busy === "email" ? <Spinner className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              Send via Resend
            </button>
            <button onClick={() => setShowEmail(false)} className="rounded-lg border px-3 py-1.5 text-xs" style={{ borderColor: "#C7D2FE", color: "#6B6B6B" }}>
              Cancel
            </button>
          </div>
          <p className="mt-1.5 text-[11px]" style={{ color: "#6B6B6B" }}>
            Sent from Black Whole &lt;noreply@error.blackwhole.online&gt; via Resend.
          </p>
        </div>
      )}
    </div>
  );
}

function AdminIssuesPage() {
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [stage, setStage] = useState<Stage>("pending");
  const [reports, setReports] = useState<AdminIssueReport[]>([]);
  const [counts, setCounts] = useState({ pending: 0, confirmed: 0, denied: 0 });
  const [loading, setLoading] = useState(true);

  const checkAdmin = useServerFn(amIAdmin);
  const listFn = useServerFn(listIssueReports);
  const countsFn = useServerFn(issueStageCounts);

  useEffect(() => {
    (async () => {
      try {
        const res = (await checkAdmin()) as { isAdmin: boolean };
        if (!res.isAdmin) {
          navigate({ to: "/dashboard" });
          return;
        }
        setIsAdmin(true);
      } catch {
        navigate({ to: "/dashboard" });
      }
    })();
  }, [checkAdmin, navigate]);

  async function load() {
    setLoading(true);
    try {
      const [listRes, countRes] = await Promise.all([
        listFn({ data: { stage } }) as Promise<{ reports: AdminIssueReport[] }>,
        countsFn() as Promise<{ pending: number; confirmed: number; denied: number }>,
      ]);
      setReports(listRes.reports);
      setCounts(countRes);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load reports");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, stage]);

  if (isAdmin === null) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
      </div>
    );
  }

  const tabs: { id: Stage; label: string; icon: typeof Clock; count: number }[] = [
    { id: "pending", label: "Pending", icon: Clock, count: counts.pending },
    { id: "confirmed", label: "Confirmed", icon: CheckCircle2, count: counts.confirmed },
    { id: "denied", label: "Denied", icon: XCircle, count: counts.denied },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "rgba(99,102,241,0.12)" }}>
          <Flag className="h-5 w-5" style={{ color: "#6366F1" }} />
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: "#1A1A1A" }}>Issue Reports</h1>
          <p className="text-sm" style={{ color: "#6B6B6B" }}>
            AI triages every report — you make the final call. Confirm or deny, and the user is emailed automatically.
          </p>
        </div>
      </div>

      <div className="mb-5 flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setStage(t.id)}
            className="flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition"
            style={
              stage === t.id
                ? { background: "#1A1A1A", color: "#fff" }
                : { background: "#F3F3F1", color: "#6B6B6B" }
            }
          >
            <t.icon className="h-4 w-4" />
            {t.label}
            <span className="rounded-full px-1.5 text-[11px]" style={{ background: stage === t.id ? "rgba(255,255,255,0.2)" : "#E5E5E0" }}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-6 w-6 animate-spin" style={{ color: "#6366F1" }} />
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border p-12 text-center" style={{ borderColor: "#E5E5E0", background: "#FAFAF8" }}>
          <p className="font-semibold" style={{ color: "#1A1A1A" }}>No {stage} reports</p>
          <p className="mt-1 text-sm" style={{ color: "#6B6B6B" }}>
            {stage === "pending" ? "New reports will appear here after AI triage." : `Nothing ${stage} yet.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <ReportCard key={r.id} report={r} onAction={() => void load()} />
          ))}
        </div>
      )}
    </div>
  );
}
