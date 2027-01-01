import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../supabase";
import { cn, getInitials } from "../lib/utils";
import { Sec } from "../components/ui/Sec";
import {
  IconCheckCircle,
  IconChevronRight,
  IconDocument,
  IconPencil,
} from "../components/icons/NavIcons";
import { useAppData } from "../context/AppDataContext";
import { getEffectiveLayer, isAdmin, isDeveloper } from "../lib/permissions";
import { ROLE_LABELS } from "../constants/roles";
import { createNotification } from "../lib/notifications";
import {
  currentReportCycleKey,
  cycleKeyForReport,
  cycleStartDate,
  defaultPeriodFrom,
  formatPeriodCs,
  formatCycleShort,
  latestCycleReport,
  nextReportCycleKey,
  recentReportCycleKeys,
  reportIsEditable,
} from "../lib/workReports";

const panelCls = "bg-ctrl-panel border border-ctrl-border rounded-xl shadow-card";
const inputCls =
  "w-full min-w-0 rounded-lg bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] transition-colors focus:border-ctrl-accent focus:ring-2 focus:ring-ctrl-accent/10";
const primaryCls =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-ctrl-accent text-white py-2.5 px-4 text-[13px] font-semibold transition-colors hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed";
const secondaryCls =
  "rounded-lg border border-ctrl-border py-2 px-4 text-[13px] font-medium text-ctrl-text2 transition-colors hover:border-ctrl-border2 hover:text-ctrl-text";
const summaryCls =
  "cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-3 rounded-lg transition-colors hover:bg-ctrl-panel2/60";
const fields = [
  ["completed", "Dokončeno", "Co se mi podařilo dokončit?"],
  ["in_progress", "Rozpracováno", "Na čem pracuji a kdy to bude hotové?"],
  ["planned", "Plán na další dva týdny", "Co mám v plánu?"],
  ["blockers", "Překážky", "S čím potřebuji pomoct?"],
  ["metrics", "Výsledky a čísla", "Jaké jsou výsledky mé práce?"],
  ["note", "Poznámka", "Další nápady nebo komentáře"],
];

function dateTime(value) {
  return new Date(value).toLocaleString("cs-CZ", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function Chevron() {
  return <IconChevronRight className="w-4 h-4 shrink-0 text-ctrl-text3 transition-transform group-open:rotate-90" />;
}

function ReportList({ reports, inbox = false, onRead, recipientNames, onEdit }) {
  if (!reports.length) {
    return (
      <p className="rounded-xl border border-dashed border-ctrl-border2 px-4 py-10 text-center text-[13px] text-ctrl-text2">
        {inbox ? "Zatím nemáš žádné přijaté reporty." : "Zatím nemáš žádné odeslané reporty."}
      </p>
    );
  }

  return (
    <div className={cn(panelCls, "divide-y divide-ctrl-border")}>
      {reports.map((report) => {
        const period = formatPeriodCs(report.period_from, report.period_to);
        const recipients = report.work_report_recipients || [];
        const unread = inbox && !report.read_at;
        return (
          <details
            key={report.id}
            className="group"
            onToggle={(e) => {
              if (unread && e.currentTarget.open) onRead(report.id);
            }}
          >
            <summary className={cn(summaryCls, "px-4 py-3.5 sm:px-5")}>
              {inbox && (
                <span className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-ctrl-panel3 text-xs font-semibold">
                  {getInitials(report.author?.name)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold break-words">
                  {inbox ? report.author?.name || "Člen" : period}
                </span>
                <span className="mt-0.5 block text-xs text-ctrl-text2">
                  {inbox ? period : `Odesláno ${dateTime(report.created_at)}`}
                </span>
              </span>
              {inbox ? (
                unread && <span className="rounded-full w-2 h-2 bg-ctrl-accent" role="img" aria-label="Nepřečteno" />
              ) : (
                <span className="text-xs text-ctrl-text2 tabular-nums text-right">
                  Přečteno {recipients.filter((r) => r.read_at).length}/{recipients.length}
                </span>
              )}
              <Chevron />
            </summary>
            <div className="px-4 pb-5 sm:px-5 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
              <div className="border-t border-ctrl-border pt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-ctrl-text2">
                  {inbox
                    ? `Odesláno ${dateTime(report.created_at)}`
                    : `Příjemci: ${recipientNames(recipients.map((r) => r.recipient_id)) || "—"}`}
                </p>
                {!inbox && reportIsEditable(report.created_at) && (
                  <button type="button" className={secondaryCls} onClick={() => onEdit(report)}>
                    Upravit
                  </button>
                )}
              </div>
              <dl className="mt-4 space-y-3">
                {fields.map(([key, label]) => report[key] && (
                  <div key={key}>
                    <dt className="font-semibold">{label}</dt>
                    <dd className="whitespace-pre-wrap text-ctrl-text2">{report[key]}</dd>
                  </div>
                ))}
                {report.hours_estimate != null && (
                  <div className="flex gap-2">
                    <dt className="font-semibold">Odhad odpracovaných hodin:</dt>
                    <dd>{report.hours_estimate}</dd>
                  </div>
                )}
              </dl>
            </div>
          </details>
        );
      })}
    </div>
  );
}

function TeamOverview({ rows, cycleLabel }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const search = query.trim().toLowerCase();
  const submitted = rows.filter((row) => row.submittedAt).length;
  const visible = rows.filter((row) =>
    (status === "all" || (status === "sent") === Boolean(row.submittedAt)) &&
    `${row.name} ${row.bucket}`.toLowerCase().includes(search)
  );

  return (
    <section>
      <Sec className="!mb-1">Cyklus od {cycleLabel}</Sec>
      <p className="text-[13px] text-ctrl-text2 mb-4">
        Odevzdáno {submitted} z {rows.length} · Chybí {rows.length - submitted}
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_190px] mb-3">
        <input
          type="search"
          className={inputCls}
          aria-label="Hledat jméno nebo buňku"
          placeholder="Hledat jméno nebo buňku…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className={inputCls} aria-label="Stav reportu" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Všichni členové</option>
          <option value="missing">Chybí</option>
          <option value="sent">Odevzdáno</option>
        </select>
      </div>
      <ul className={cn(panelCls, "divide-y divide-ctrl-border")}>
        {!visible.length && <li className="p-5 text-[13px] text-ctrl-text2">Žádný člen neodpovídá filtru.</li>}
        {visible.map((row) => (
          <li key={row.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold break-words">{row.name}{row.mine && " · ty"}</div>
              <div className="text-xs text-ctrl-text2">
                {row.bucket}{ROLE_LABELS[row.layer] && ` · ${ROLE_LABELS[row.layer]}`}
              </div>
            </div>
            {row.submittedAt ? (
              <span className="flex items-center gap-1.5 text-xs text-ctrl-text2">
                <IconCheckCircle className="w-4 h-4 text-ctrl-success" />
                <span className="sr-only">Odevzdáno </span>{dateTime(row.submittedAt)}
              </span>
            ) : (
              <span className="text-xs text-ctrl-warning">Chybí</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const EMPTY_FORM = {
  period_from: "",
  period_to: "",
  completed: "",
  in_progress: "",
  planned: "",
  blockers: "",
  metrics: "",
  note: "",
  hours_estimate: "",
  recipients: [],
};

function leaderIdsForProfile(profile, members) {
  const buckets = (profile?.memberships || []).map((m) => m.bucket);
  if (profile?.bucket && profile.bucket !== "all") buckets.push(profile.bucket);
  const uniq = [...new Set(buckets)];
  return (members || [])
    .filter((m) => {
      if (String(m.id) === String(profile.id)) return false;
      const layer = getEffectiveLayer(m);
      if (["admin", "developer", "predsednictvo"].includes(layer)) return true;
      return (m.memberships || []).some(
        (mem) => uniq.includes(mem.bucket) && mem.layer === "vedouci",
      );
    })
    .map((m) => m.id);
}

function formFromReport(report) {
  const recipients = (report.work_report_recipients || []).map((r) => r.recipient_id);
  return {
    period_from: report.period_from,
    period_to: report.period_to,
    completed: report.completed || "",
    in_progress: report.in_progress || "",
    planned: report.planned || "",
    blockers: report.blockers || "",
    metrics: report.metrics || "",
    note: report.note || "",
    hours_estimate:
      report.hours_estimate == null ? "" : String(report.hours_estimate),
    recipients,
  };
}

async function notifyRecipients({
  recipientIds,
  author,
  report,
  mode,
}) {
  const title =
    mode === "update"
      ? "Upravený pracovní report"
      : mode === "added"
        ? "Pracovní report — jsi nový příjemce"
        : "Nový pracovní report";
  const body =
    mode === "update"
      ? `${author.name} upravil/a report za ${formatPeriodCs(report.period_from, report.period_to)}`
      : `${author.name} poslal/a report za ${formatPeriodCs(report.period_from, report.period_to)}`;

  await Promise.all(
    (recipientIds || []).map((rid) =>
      createNotification({
        type: "work_report",
        title,
        body,
        user_target: rid,
        created_by: author.id,
        ref_id: report.id,
      }),
    ),
  );
}

export function WorkReportsPage() {
  const { profile, members } = useAppData();
  const pageRef = useRef(null);
  const [tab, setTab] = useState("overview");
  const [sent, setSent] = useState([]);
  const [received, setReceived] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [overviewError, setOverviewError] = useState(false);
  const [filterAuthor, setFilterAuthor] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState("");

  const layer = getEffectiveLayer(profile);
  const seesAllMembers = isAdmin(layer) || isDeveloper(layer);

  const suggested = useMemo(
    () => leaderIdsForProfile(profile, members),
    [profile, members],
  );

  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    period_from: defaultPeriodFrom(null),
    period_to: new Date().toISOString().slice(0, 10),
    recipients: [...suggested],
  }));

  const toggleRecipient = (id) => {
    const key = String(id);
    setForm((f) => {
      const has = f.recipients.some((r) => String(r) === key);
      return {
        ...f,
        recipients: has
          ? f.recipients.filter((r) => String(r) !== key)
          : [...f.recipients, id],
      };
    });
  };

  const recipientChoices = useMemo(() => {
    const q = recipientQuery.trim().toLowerCase();
    return (members || [])
      .filter((m) => String(m.id) !== String(profile?.id))
      .filter((m) => !q || String(m.name || "").toLowerCase().includes(q))
      .sort((a, b) => {
        const as = suggested.includes(a.id) ? 0 : 1;
        const bs = suggested.includes(b.id) ? 0 : 1;
        if (as !== bs) return as - bs;
        return String(a.name || "").localeCompare(String(b.name || ""), "cs");
      });
  }, [members, profile?.id, recipientQuery, suggested]);

  const load = useCallback(async () => {
    if (!profile?.id) return;
    setLoading(true);
    const [{ data: mine }, { data: inbox }, submissionResult] = await Promise.all([
      supabase
        .from("work_reports")
        .select("*, work_report_recipients(recipient_id, read_at)")
        .eq("author_id", profile.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("work_report_recipients")
        .select("read_at, report_id, work_reports(*)")
        .eq("recipient_id", profile.id),
      seesAllMembers
        ? supabase.rpc("work_report_cycle_submissions")
        : Promise.resolve({ data: [], error: null }),
    ]);
    setOverviewError(Boolean(submissionResult.error));
    setSubmissions(submissionResult.data || []);

    setSent(mine || []);
    const recv = (inbox || [])
      .map((row) => {
        const report = row.work_reports;
        if (!report) return null;
        const author = (members || []).find(
          (m) => String(m.id) === String(report.author_id),
        );
        return {
          ...report,
          read_at: row.read_at,
          author: author ? { name: author.name, role: author.role } : null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    setReceived(recv);

    if (!editingId) {
      const last = (mine || [])[0]?.created_at;
      setForm((f) => ({
        ...f,
        period_from: defaultPeriodFrom(last),
        period_to: new Date().toISOString().slice(0, 10),
        recipients: f.recipients?.length ? f.recipients : [...suggested],
      }));
    }
    setLoading(false);
  }, [profile?.id, suggested, members, editingId, seesAllMembers]);

  useEffect(() => {
    load();
  }, [load]);

  const cycleReport = useMemo(() => latestCycleReport(sent), [sent]);
  const cycleKey = currentReportCycleKey();
  const nextCycleKey = nextReportCycleKey();
  const cycleLabel = cycleStartDate(cycleKey).toLocaleDateString("cs-CZ");
  const nextCycleLabel = cycleStartDate(nextCycleKey).toLocaleDateString("cs-CZ");

  const overviewRows = useMemo(() => {
    const submittedAtByAuthor = new Map(
      (submissions || []).map((row) => [String(row.author_id), row.submitted_at]),
    );
    if (cycleReport && !submittedAtByAuthor.has(String(profile?.id))) {
      submittedAtByAuthor.set(String(profile.id), cycleReport.created_at);
    }
    return (members || [])
      .map((member) => ({
        id: member.id,
        name: member.name || "Člen",
        bucket: member.bucket || "Bez buňky",
        layer: getEffectiveLayer(member),
        submittedAt: submittedAtByAuthor.get(String(member.id)) || null,
        mine: String(member.id) === String(profile?.id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "cs"));
  }, [submissions, members, cycleReport, profile?.id]);

  const myHistory = useMemo(() => {
    const joinedAt = profile?.created_at ? new Date(profile.created_at) : null;
    const reportByCycle = new Map();
    for (const report of sent) {
      const key = cycleKeyForReport(report.created_at);
      if (!key || reportByCycle.has(key)) continue;
      reportByCycle.set(key, report);
    }
    const recent = recentReportCycleKeys(8);
    const cycles = recent.filter((key, index) => {
      if (!joinedAt || Number.isNaN(joinedAt.getTime())) return true;
      return cycleStartDate(recent[index + 1] || nextCycleKey) > joinedAt;
    });
    const done = cycles.filter((key) => reportByCycle.has(key)).length;
    return { cycles, reportByCycle, done };
  }, [sent, profile?.created_at, nextCycleKey]);

  const namesById = useMemo(
    () => new Map((members || []).map((member) => [String(member.id), member.name])),
    [members],
  );
  const recipientNames = (ids) => ids.map((id) => namesById.get(String(id))).filter(Boolean).join(", ");

  const startEdit = (report) => {
    setViewOnly(!reportIsEditable(report?.created_at));
    setEditingId(report.id);
    setForm(formFromReport(report));
    setRecipientQuery("");
    setTab("compose");
    setError(null);
    pageRef.current?.scrollIntoView({ block: "start" });
  };

  const cancelEdit = () => {
    setTab("overview");
    setError(null);
    setRecipientQuery("");
    setEditingId(null);
    setViewOnly(false);
    const last = sent[0]?.created_at;
    setForm({
      ...EMPTY_FORM,
      period_from: defaultPeriodFrom(last),
      period_to: new Date().toISOString().slice(0, 10),
      recipients: [...suggested],
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (viewOnly) return;
    const editing = editingId ? sent.find((r) => r.id === editingId) : null;
    if (editing && !reportIsEditable(editing.created_at)) {
      setViewOnly(true);
      setError("Tenhle report už je z minulého cyklu a jde jen zobrazit.");
      return;
    }
    if (!form.recipients.length) {
      setError("Vyber alespoň jednoho příjemce.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const payload = {
      period_from: form.period_from,
      period_to: form.period_to,
      completed: form.completed.trim(),
      in_progress: form.in_progress.trim(),
      planned: form.planned.trim(),
      blockers: form.blockers.trim(),
      metrics: form.metrics.trim(),
      note: form.note.trim(),
      hours_estimate:
        form.hours_estimate === "" ? null : Number(form.hours_estimate),
    };

    try {
      if (editingId) {
        const previous = sent.find((r) => r.id === editingId);
        const prevIds = new Set(
          (previous?.work_report_recipients || []).map((r) => String(r.recipient_id)),
        );
        const nextIds = form.recipients.map(String);
        const added = nextIds.filter((id) => !prevIds.has(id));
        const kept = nextIds.filter((id) => prevIds.has(id));

        const { data: updated, error: updErr } = await supabase
          .from("work_reports")
          .update(payload)
          .eq("id", editingId)
          .eq("author_id", profile.id)
          .select("*")
          .single();
        if (updErr) throw updErr;

        if (added.length) {
          const { error: linkErr } = await supabase
            .from("work_report_recipients")
            .insert(
              added.map((id) => ({
                report_id: editingId,
                recipient_id: id,
              })),
            );
          if (linkErr) throw linkErr;
        }

        // Content change → notify existing recipients; new people get "added" notice
        if (kept.length) {
          await notifyRecipients({
            recipientIds: kept,
            author: profile,
            report: { ...updated, id: editingId },
            mode: "update",
          });
        }
        if (added.length) {
          await notifyRecipients({
            recipientIds: added,
            author: profile,
            report: { ...updated, id: editingId },
            mode: "added",
          });
        }

        setEditingId(null);
        setViewOnly(false);
      } else {
        const { data: created, error: insErr } = await supabase
          .from("work_reports")
          .insert([{ ...payload, author_id: profile.id }])
          .select("*")
          .single();
        if (insErr) throw insErr;

        const { error: linkErr } = await supabase
          .from("work_report_recipients")
          .insert(
            form.recipients.map((id) => ({
              report_id: created.id,
              recipient_id: id,
            })),
          );
        if (linkErr) throw linkErr;

        await notifyRecipients({
          recipientIds: form.recipients,
          author: profile,
          report: created,
          mode: "create",
        });

        setForm({
          ...EMPTY_FORM,
          period_from: defaultPeriodFrom(created.created_at),
          period_to: new Date().toISOString().slice(0, 10),
          recipients: [...suggested],
        });
      }
      await load();
      setTab("overview");
      setRecipientQuery("");
      pageRef.current?.scrollIntoView({ block: "start" });
    } catch (err) {
      setError(err?.message || "Uložení selhalo.");
    } finally {
      setSubmitting(false);
    }
  };

  const markRead = async (reportId) => {
    await supabase
      .from("work_report_recipients")
      .update({ read_at: new Date().toISOString() })
      .eq("report_id", reportId)
      .eq("recipient_id", profile.id);
    setReceived((prev) =>
      prev.map((r) =>
        r.id === reportId ? { ...r, read_at: new Date().toISOString() } : r,
      ),
    );
  };

  const filteredReceived = useMemo(() => {
    if (filterAuthor === "all") return received;
    return received.filter((r) => String(r.author_id) === filterAuthor);
  }, [received, filterAuthor]);

  const authors = useMemo(() => {
    const map = new Map();
    for (const r of received) {
      map.set(r.author_id, r.author?.name || r.author_id);
    }
    return [...map.entries()];
  }, [received]);

  const unread = received.filter((report) => !report.read_at).length;
  const composing = tab === "compose";

  return (
    <div className="animate-fade-in max-w-3xl scroll-mt-20" ref={pageRef}>
      <div className="flex mb-5 border-b border-ctrl-border">
        {[
          { id: "overview", label: "Moje reporty" },
          { id: "inbox", label: "Přijaté" },
          ...(seesAllMembers ? [{ id: "team", label: "Tým" }] : []),
        ].map(({ id, label }) => {
          const active = tab === id || (composing && id === "overview");
          return (
            <button
              type="button"
              key={id}
              aria-pressed={active}
              disabled={submitting}
              onClick={() => {
                if (composing && editingId) cancelEdit();
                setTab(id);
              }}
              className={cn(
                "flex items-center gap-2 py-2.5 px-2.5 min-[480px]:px-5 text-[13px] font-medium border-b-2 -mb-px transition-colors",
                active ? "text-ctrl-text border-ctrl-accent" : "text-ctrl-text2 border-transparent hover:text-ctrl-text",
              )}
            >
              {label}
              {id === "inbox" && unread > 0 && (
                <span className="text-xs tabular-nums text-ctrl-accent" aria-label={`Nepřečteno: ${unread}`}>{unread}</span>
              )}
            </button>
          );
        })}
      </div>

      {loading && !composing ? (
        <p role="status" className="text-[13px] text-ctrl-text2">Načítám reporty…</p>
      ) : tab === "overview" && (
        <div className="space-y-6">
          <section className={panelCls}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 sm:p-5">
              <div className="flex items-center gap-3.5 flex-1">
                <span className={cn(
                  "flex items-center justify-center w-10 h-10 shrink-0 rounded-lg",
                  cycleReport ? "bg-ctrl-success/15 text-ctrl-success" : "bg-ctrl-accent/15 text-ctrl-accent",
                )}>
                  {cycleReport ? <IconCheckCircle className="w-5 h-5" /> : <IconDocument className="w-5 h-5" />}
                </span>
                <div>
                  <h2 className="font-semibold text-base tracking-tight">
                    {cycleReport ? "Report odevzdán" : "Report čeká na odeslání"}
                  </h2>
                  <p className="flex flex-wrap gap-x-3 text-xs text-ctrl-text2 mt-1">
                    <span>Cyklus od {cycleLabel}</span>
                    <span>Další termín {nextCycleLabel}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={cycleReport ? secondaryCls : primaryCls}
                onClick={() => cycleReport ? startEdit(cycleReport) : setTab("compose")}
              >
                {!cycleReport && <IconPencil className="w-4 h-4" />}
                {cycleReport ? "Upravit report" : "Napsat report"}
              </button>
            </div>
            {myHistory.cycles.length > 1 && (
              <details className="group border-t border-ctrl-border">
                <summary className={cn(summaryCls, "py-3 px-4 sm:px-5 text-xs text-ctrl-text2")}>
                  <span className="flex-1">Poslední cykly</span>
                  <span className="flex gap-1" aria-hidden>
                    {myHistory.cycles.map((key) => (
                      <span
                        key={key}
                        className={cn(
                          "w-2.5 sm:w-4 h-1.5 rounded-sm",
                          myHistory.reportByCycle.has(key) ? "bg-ctrl-success" : "bg-ctrl-border2",
                        )}
                      />
                    ))}
                  </span>
                  <span className="tabular-nums">{myHistory.done} z {myHistory.cycles.length}</span>
                  <Chevron />
                </summary>
                <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-4 sm:px-5 pb-4 pt-1 text-xs">
                  {myHistory.cycles.map((key) => (
                    <li key={key} className="flex gap-2">
                      {formatCycleShort(key)}
                      {myHistory.reportByCycle.has(key)
                        ? <span className="text-ctrl-success">Odevzdáno</span>
                        : <span className="text-ctrl-text2">Chybí</span>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <section>
            <Sec>Odeslané reporty</Sec>
            <ReportList reports={sent} recipientNames={recipientNames} onEdit={startEdit} />
          </section>
          <details className="group text-[13px] text-ctrl-text2">
            <summary className="inline-flex gap-2 items-center cursor-pointer hover:text-ctrl-text">
              <Chevron /> Jak fungují reporty?
            </summary>
            <p className="mt-2 max-w-prose leading-relaxed">
              V pátek každého sudého týdne začíná nový cyklus. Do začátku dalšího
              cyklu můžeš report poslat i upravit. Po odeslání už připomínku nedostaneš.
              Report vidíš jen ty, vybraní příjemci a administrátoři.
            </p>
          </details>
        </div>
      )}

      {composing && (
        <form onSubmit={submit} className={cn(panelCls, "p-4 sm:p-5 space-y-5")}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight">
                {viewOnly ? "Detail reportu" : editingId ? "Upravit report" : "Nový report"}
              </h2>
              <p className="text-xs text-ctrl-text2 mt-1 break-words">
                {profile?.name}{profile?.role && ` · ${profile.role}`}
              </p>
            </div>
            <button type="button" className={secondaryCls} onClick={cancelEdit} disabled={submitting}>
              {viewOnly ? "Zavřít" : "Zrušit"}
            </button>
          </div>
          <fieldset disabled={viewOnly || submitting} className="grid grid-cols-2 sm:grid-cols-3 gap-3 min-w-0">
            {[["period_from", "Období od"], ["period_to", "Období do"]].map(([key, label]) => (
              <label key={key} className="min-w-0 text-[13px] font-medium">
                {label}
                <input
                  type="date"
                  className={cn(inputCls, "mt-1.5 font-normal max-[420px]:px-1.5")}
                  required
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                />
              </label>
            ))}
            <label className="col-span-2 sm:col-span-1 text-[13px] font-medium">
              Odpracované hodiny
              <input
                type="number"
                min="0"
                step="0.5"
                className={cn(inputCls, "mt-1.5 font-normal")}
                placeholder="Odhad (nepovinné)"
                value={form.hours_estimate}
                onChange={(e) => setForm((f) => ({ ...f, hours_estimate: e.target.value }))}
              />
            </label>
          </fieldset>
          <fieldset disabled={viewOnly || submitting} className="grid sm:grid-cols-2 gap-4 min-w-0">
            {fields.map(([key, label, placeholder]) => (
              <label key={key} className="text-[13px] font-medium">
                {label}
                {key === "note" && <span className="font-normal text-ctrl-text2"> (nepovinné)</span>}
                <textarea
                  className={cn(inputCls, "mt-1.5 block min-h-[92px] resize-y font-normal leading-relaxed")}
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  required={key !== "note"}
                />
              </label>
            ))}
          </fieldset>
          <details className="group border-y border-ctrl-border" open={!suggested.length && !editingId}>
            <summary className={cn(summaryCls, "py-3.5 text-[13px]")}>
              <span className="font-medium">Příjemci ({form.recipients.length})</span>
              <span className="flex-1 truncate text-ctrl-text2">
                {recipientNames(form.recipients) || "Vybrat příjemce"}
              </span>
              <Chevron />
            </summary>
            <fieldset disabled={viewOnly || submitting} className="pb-3 min-w-0">
              <input
                type="search"
                className={inputCls}
                aria-label="Hledat příjemce"
                placeholder="Hledat příjemce…"
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
              />
              <div className="mt-2 max-h-44 overflow-y-auto">
                {!recipientChoices.length && <p className="p-2 text-xs text-ctrl-text2">Nikdo nenalezen.</p>}
                {recipientChoices.map((member) => (
                  <label key={member.id} className="flex items-center gap-2.5 px-2 py-2 text-[13px] rounded-lg cursor-pointer hover:bg-ctrl-panel2">
                    <input
                      type="checkbox"
                      checked={form.recipients.some((id) => String(id) === String(member.id))}
                      onChange={() => toggleRecipient(member.id)}
                      className="focus-visible:ring-2 focus-visible:ring-ctrl-accent"
                    />
                    {member.name}
                  </label>
                ))}
              </div>
            </fieldset>
          </details>
          {error && <p role="alert" className="text-[13px] text-ctrl-danger">{error}</p>}
          {!viewOnly && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <p className="text-xs text-ctrl-text2">
                {editingId ? "Příjemci dostanou upozornění na změny." : "Report vidíš jen ty, příjemci a administrátoři."}
              </p>
              <button type="submit" className={primaryCls} disabled={submitting}>
                {submitting ? "Ukládám…" : editingId ? "Uložit změny" : "Odeslat report"}
              </button>
            </div>
          )}
        </form>
      )}

      {!loading && tab === "inbox" && (
        <section>
          {authors.length > 0 && (
            <select
              className={cn(inputCls, "sm:max-w-xs mb-4")}
              aria-label="Odesílatel"
              value={filterAuthor}
              onChange={(e) => setFilterAuthor(e.target.value)}
            >
              <option value="all">Všichni odesílatelé</option>
              {authors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          )}
          <ReportList reports={filteredReceived} inbox onRead={markRead} />
        </section>
      )}

      {!loading && tab === "team" && seesAllMembers && (
        overviewError ? (
          <p role="alert" className="text-[13px] text-ctrl-danger">Přehled členů se nepodařilo načíst.</p>
        ) : (
          <TeamOverview rows={overviewRows} cycleLabel={cycleLabel} />
        )
      )}
    </div>
  );
}
