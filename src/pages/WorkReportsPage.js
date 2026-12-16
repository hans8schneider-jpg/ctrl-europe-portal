import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { cn } from "../lib/utils";
import { Sec } from "../components/ui/Sec";
import { useAppData } from "../context/AppDataContext";
import { getEffectiveLayer, isAdmin, isDeveloper } from "../lib/permissions";
import { ROLE_LABELS } from "../constants/roles";
import { createNotification } from "../lib/notifications";
import {
  currentReportCycleKey,
  cycleKeyForReport,
  cycleStartDate,
  defaultPeriodFrom,
  formatCycleDateCs,
  formatCycleShort,
  hasReportForCurrentCycle,
  latestCycleReport,
  nextReportCycleKey,
  recentReportCycleKeys,
  reportIsEditable,
} from "../lib/workReports";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none focus:border-ctrl-accent";
const areaCls = cn(inputCls, "min-h-[72px] resize-y");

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
      ? `${author.name} upravil/a report za ${report.period_from} – ${report.period_to}`
      : `${author.name} poslal/a report za ${report.period_from} – ${report.period_to}`;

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
  const [tab, setTab] = useState("overview");
  const [sent, setSent] = useState([]);
  const [received, setReceived] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [overviewError, setOverviewError] = useState(false);
  const [overviewQuery, setOverviewQuery] = useState("");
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

  const cycleDone = useMemo(() => hasReportForCurrentCycle(sent), [sent]);
  const cycleReport = useMemo(() => latestCycleReport(sent), [sent]);
  const cycleKey = currentReportCycleKey();
  const nextCycleKey = nextReportCycleKey();
  const cycleLabel = formatCycleDateCs(cycleKey);
  const nextCycleLabel = formatCycleDateCs(nextCycleKey);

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

  const overviewQueryNorm = overviewQuery.trim().toLowerCase();
  const visibleOverviewRows = overviewQueryNorm
    ? overviewRows.filter(
        (row) =>
          row.name.toLowerCase().includes(overviewQueryNorm) ||
          row.bucket.toLowerCase().includes(overviewQueryNorm),
      )
    : overviewRows;
  const missingRows = visibleOverviewRows.filter((row) => !row.submittedAt);
  const submittedRows = visibleOverviewRows.filter((row) => row.submittedAt);
  const missingTotal = overviewRows.filter((row) => !row.submittedAt).length;
  const submittedTotal = overviewRows.length - missingTotal;

  const myHistory = useMemo(() => {
    const joinedAt = profile?.created_at ? new Date(profile.created_at) : null;
    const reportByCycle = new Map();
    for (const report of sent) {
      const key = cycleKeyForReport(report.created_at);
      if (!key || reportByCycle.has(key)) continue;
      reportByCycle.set(key, report);
    }
    const cycles = recentReportCycleKeys(8).filter((key) => {
      if (!joinedAt || Number.isNaN(joinedAt.getTime())) return true;
      const end = cycleStartDate(key);
      end.setDate(end.getDate() + 14);
      return end > joinedAt;
    });
    const done = cycles.filter((key) => reportByCycle.has(key)).length;
    const last = sent[0] || null;
    return { cycles, reportByCycle, done, last };
  }, [sent, profile?.created_at]);

  const startEdit = (report) => {
    setViewOnly(!reportIsEditable(report?.created_at));
    setEditingId(report.id);
    setForm(formFromReport(report));
    setTab("compose");
    setError(null);
  };

  const cancelEdit = () => {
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

  const showComposeForm = editingId || !cycleDone;

  const recipientPicker = (
    <div className="block text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <span className="font-mono text-[9px] uppercase text-ctrl-text2">
          Příjemci (můžeš vybrat více)
        </span>
        <span className="font-mono text-[9px] text-ctrl-text3">
          vybráno {form.recipients.length}
        </span>
      </div>
      <p className="text-[11px] text-ctrl-text2 mb-2 leading-relaxed">
        {viewOnly
          ? "Příjemci v době odeslání. Po začátku dalšího cyklu je už nejde měnit."
          : "Předvybraný je vedoucí buňky — další lidi můžeš přidat zaškrtnutím."}
        {!viewOnly && editingId
          ? " Nově přidaní dostanou oznámení; stávající dostanou upozornění na úpravu."
          : ""}
      </p>
      {!viewOnly && (
      <input
        type="search"
        className={cn(inputCls, "mb-2")}
        placeholder="Hledat jméno…"
        value={recipientQuery}
        onChange={(e) => setRecipientQuery(e.target.value)}
      />
      )}
      <div className="max-h-[180px] overflow-y-auto border border-ctrl-border bg-ctrl-bg2/20">
        {recipientChoices.length === 0 ? (
          <p className="p-3 font-mono text-[10px] text-ctrl-text2">Nikdo nenalezen.</p>
        ) : (
          recipientChoices.filter((m) => !viewOnly || form.recipients.some((r) => String(r) === String(m.id))).map((m) => {
            const checked = form.recipients.some((r) => String(r) === String(m.id));
            const isLeader = suggested.includes(m.id);
            return (
              <label
                key={m.id}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 cursor-pointer border-b border-ctrl-border last:border-b-0 hover:bg-ctrl-bg2/50",
                  checked && "bg-[rgba(42,107,255,0.06)]",
                )}
              >
                <input
                  type="checkbox"
                  className="accent-[var(--ctrl-accent,#2a6bff)]"
                  checked={checked}
                  disabled={viewOnly}
                  onChange={() => {
                    if (!viewOnly) toggleRecipient(m.id);
                  }}
                />
                <span className="flex-1 min-w-0 truncate text-[13px]">
                  {m.name}
                  {isLeader ? (
                    <span className="ml-1.5 font-mono text-[9px] text-ctrl-accent uppercase tracking-wide">
                      vedoucí
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="animate-fade-in max-w-[820px]">
      <Sec>PRACOVNÍ REPORTY</Sec>
      <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed">
        Jméno a role z profilu: <strong>{profile?.name}</strong>
        {profile?.role ? ` · ${profile.role}` : ""}. Pracovní report vidí jen ty, příjemci a
        admin.
      </p>

      <div className="mb-4 border border-ctrl-border bg-ctrl-bg2/25 p-3.5 space-y-2">
        <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
          Jak fungují cykly
        </div>
        <p className="text-[12px] text-ctrl-text2 leading-relaxed">
          Společný cyklus je <strong>každý sudý pátek</strong> (pátek v sudém
          ISO týdnu). Od toho dne máš odeslat jeden report. Když ho pošleš,
          připomínka se už neukáže. Když ne, přijde oznámení ve zvonku a push.
          Při prvním otevření portálu v ten pátek nebo později vyskočí okno jednou.
        </p>
        <ul className="text-[12px] text-ctrl-text2 leading-relaxed list-disc pl-4 space-y-1">
          <li>
            Aktuální cyklus: <strong>{cycleLabel}</strong>
            {cycleDone ? " · odevzdáno" : " · čeká na odeslání"}
          </li>
          <li>
            Další cyklus: <strong>{nextCycleLabel}</strong>
          </li>
          <li>
            Příjemců můžeš vybrat více (předvybraný vedoucí). Nový i upravený
            report dostanou jako oznámení a push.
          </li>
          <li>
            Report z aktuálního cyklu můžeš upravovat, dokud nezačne další. Potom už jen zobrazit.
          </li>
        </ul>
      </div>

      <div className="flex gap-0 mb-4 border-b border-ctrl-border overflow-x-auto">
        {[
          { id: "overview", label: "Přehled" },
          { id: "compose", label: "Odeslat" },
          { id: "inbox", label: "Přijaté" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if (t.id !== "compose" && editingId) cancelEdit();
              setTab(t.id);
            }}
            className={cn(
              "py-2 px-4 font-mono text-[10px] tracking-[2px] uppercase border-b-2 -mb-px whitespace-nowrap shrink-0",
              tab === t.id
                ? "text-ctrl-accent border-ctrl-accent"
                : "text-ctrl-text2 border-transparent",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 max-[900px]:grid-cols-1">
            <div className={cn(
              "p-4 bg-ctrl-panel border border-ctrl-border border-b-2",
              cycleDone ? "border-b-ctrl-success" : "border-b-ctrl-warning",
            )}>
              <div className={cn(
                "text-[15px] font-semibold leading-tight mb-1",
                cycleDone ? "text-ctrl-success" : "text-ctrl-warning",
              )}>
                {loading ? "—" : cycleDone ? "Odevzdáno" : "Chybí odeslat"}
              </div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Tento cyklus od {cycleLabel}
              </div>
            </div>
            <div className="p-4 bg-ctrl-panel border border-ctrl-border border-b-2 border-b-ctrl-accent">
              <div className="text-[15px] font-semibold leading-tight mb-1">
                {loading
                  ? "—"
                  : myHistory.last
                    ? new Date(myHistory.last.created_at).toLocaleString("cs-CZ", {
                        day: "numeric",
                        month: "numeric",
                        year: "numeric",
                      })
                    : "Zatím nikdy"}
              </div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Naposledy odesláno
              </div>
            </div>
            <div className="p-4 bg-ctrl-panel border border-ctrl-border border-b-2 border-b-ctrl-info">
              <div className="text-[15px] font-semibold leading-tight mb-1">{nextCycleLabel}</div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Další termín
              </div>
            </div>
            <div className="p-4 bg-ctrl-panel border border-ctrl-border border-b-2 border-b-ctrl-success">
              <div className="text-[15px] font-semibold leading-tight mb-1">
                {loading ? "—" : `${myHistory.done} z ${myHistory.cycles.length}`}
              </div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Odevzdáno v posledních cyklech
              </div>
            </div>
          </div>

          <div>
            <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-2">
              Jak často reportuješ
            </div>
            <p className="text-[12px] text-ctrl-text2 leading-relaxed mb-3">
              Každý dílek je jeden cyklus, od staršího po aktuální. Zelený je odevzdaný, žlutý chybí.
              Další povinný termín je {nextCycleLabel}.
            </p>
            <div className="flex flex-wrap gap-2">
              {myHistory.cycles.map((key) => {
                const report = myHistory.reportByCycle.get(key);
                const current = key === cycleKey;
                return (
                  <div
                    key={key}
                    className={cn(
                      "min-w-[72px] px-2 py-2 border text-center",
                      report
                        ? "border-ctrl-success bg-[rgba(0,229,160,0.08)]"
                        : "border-ctrl-warning bg-[rgba(255,184,0,0.08)]",
                      current && "ring-1 ring-ctrl-accent",
                    )}
                    title={formatCycleDateCs(key)}
                  >
                    <div className="font-mono text-[10px] text-ctrl-text">{formatCycleShort(key)}</div>
                    <div className={cn(
                      "font-mono text-[8px] tracking-wide uppercase mt-1",
                      report ? "text-ctrl-success" : "text-ctrl-warning",
                    )}>
                      {report ? "Odevzdáno" : "Chybí"}
                      {current ? " · teď" : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {!loading && !cycleDone && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-ctrl-warning bg-[rgba(255,184,0,0.08)] p-3.5">
              <div>
                <div className="text-[13px] font-semibold">Tvůj report za tento cyklus chybí</div>
                <div className="text-[12px] text-ctrl-text2">Pošli ho do dalšího termínu {nextCycleLabel}.</div>
              </div>
              <button
                type="button"
                onClick={() => setTab("compose")}
                className="font-mono text-[9px] tracking-[1.2px] uppercase py-2 px-3 bg-ctrl-accent text-white"
              >
                Napsat report
              </button>
            </div>
          )}

          <div>
            <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-2">
              Tvoje historie
            </div>
            <div className="border border-ctrl-border bg-ctrl-panel">
              {loading ? (
                <p className="p-3 font-mono text-[10px] text-ctrl-text2">Načítám…</p>
              ) : sent.length === 0 ? (
                <p className="p-3 font-mono text-[10px] text-ctrl-text2">
                  Zatím žádný odeslaný report.
                </p>
              ) : (
                sent.map((report, index) => (
                  <div
                    key={report.id}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5",
                      index < sent.length - 1 && "border-b border-ctrl-border",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold">
                        {report.period_from} – {report.period_to}
                      </div>
                      <div className="font-mono text-[9px] text-ctrl-text2">
                        Odesláno {new Date(report.created_at).toLocaleString("cs-CZ")}
                        {cycleKeyForReport(report.created_at)
                          ? ` · cyklus ${formatCycleShort(cycleKeyForReport(report.created_at))}`
                          : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(report)}
                      className="shrink-0 font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 border border-ctrl-accent text-ctrl-accent"
                    >
                      {reportIsEditable(report.created_at) ? "Upravit" : "Zobrazit"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {seesAllMembers && (
          <>
          <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 pt-2">
            Členové v tomto cyklu
          </div>
          <p className="text-[12px] text-ctrl-text2 leading-relaxed">
            Vidíš, komu report chybí a kdo ho už poslal. Text reportu zůstává u autora, příjemců a admina.
          </p>
          {overviewError && (
            <p className="font-mono text-[10px] text-ctrl-danger">
              Přehled všech členů se nepodařilo načíst.
            </p>
          )}
          {!overviewError && (
          <>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 bg-ctrl-panel border border-ctrl-border border-b-2 border-b-ctrl-warning">
              <div className="font-mono text-3xl font-bold leading-none mb-1 text-ctrl-warning">
                {loading ? "—" : missingTotal}
              </div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Chybí odeslat
              </div>
            </div>
            <div className="p-4 bg-ctrl-panel border border-ctrl-border border-b-2 border-b-ctrl-success">
              <div className="font-mono text-3xl font-bold leading-none mb-1 text-ctrl-success">
                {loading ? "—" : submittedTotal}
              </div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                Odevzdáno
              </div>
            </div>
          </div>
          <input
            className={inputCls}
            placeholder="Hledat jméno nebo buňku…"
            value={overviewQuery}
            onChange={(e) => setOverviewQuery(e.target.value)}
          />

          {[
            {
              title: "Chybí",
              rows: missingRows,
              empty: overviewQueryNorm
                ? "Tomuhle hledání nikdo neodpovídá."
                : "Všichni report za tento cyklus poslali.",
            },
            {
              title: "Odevzdáno",
              rows: submittedRows,
              empty: overviewQueryNorm
                ? "Tomuhle hledání nikdo neodpovídá."
                : "Zatím tu nikdo odevzdaný report nemá.",
            },
          ].map((section) => (
            <div key={section.title}>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-2">
                {section.title} · {section.rows.length}
              </div>
              <div className="border border-ctrl-border bg-ctrl-panel">
                {loading ? (
                  <p className="p-3 font-mono text-[10px] text-ctrl-text2">Načítám…</p>
                ) : section.rows.length === 0 ? (
                  <p className="p-3 font-mono text-[10px] text-ctrl-text2">{section.empty}</p>
                ) : (
                  section.rows.map((row, index) => (
                    <div
                      key={row.id}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5",
                        index < section.rows.length - 1 && "border-b border-ctrl-border",
                        row.mine && !row.submittedAt && "bg-[rgba(255,184,0,0.06)]",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold truncate">
                          {row.name}
                          {row.mine ? " · ty" : ""}
                        </div>
                        <div className="font-mono text-[9px] text-ctrl-text2 truncate">
                          {row.bucket}
                          {ROLE_LABELS[row.layer] ? ` · ${ROLE_LABELS[row.layer]}` : ""}
                        </div>
                      </div>
                      {row.submittedAt ? (
                        <span className="shrink-0 font-mono text-[9px] text-ctrl-success text-right">
                          {new Date(row.submittedAt).toLocaleString("cs-CZ", {
                            day: "numeric",
                            month: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      ) : (
                        <span className="shrink-0 font-mono text-[9px] tracking-wide uppercase text-ctrl-warning">
                          Chybí
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
          </>
          )}
          </>
          )}
        </div>
      )}

      {error && (
        <p className="font-mono text-[10px] text-ctrl-danger mb-3">{error}</p>
      )}

      {tab === "compose" && cycleDone && !editingId && (
        <div className="border border-ctrl-border bg-ctrl-panel p-5 space-y-3">
          <p className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-success">
            Vše je odevzdáno
          </p>
          <h2 className="text-[15px] font-semibold">
            Report za aktuální cyklus už máš odeslaný
          </h2>
          <p className="text-[13px] text-ctrl-text2 leading-relaxed">
            Cyklus od {cycleLabel}
            {cycleReport
              ? ` · odesláno ${new Date(cycleReport.created_at).toLocaleString("cs-CZ")}`
              : ""}
            {cycleReport
              ? ` · období v reportu ${cycleReport.period_from} – ${cycleReport.period_to}`
              : ""}
            . Upravovat ho můžeš do {nextCycleLabel}. Od toho dne už jen zobrazit.
          </p>
          <div className="flex flex-wrap gap-2">
            {cycleReport && (
              <button
                type="button"
                onClick={() => startEdit(cycleReport)}
                className="font-mono text-[9px] tracking-[1.2px] uppercase py-2 px-3 bg-ctrl-accent text-white"
              >
                Upravit report
              </button>
            )}
          </div>
        </div>
      )}

      {tab === "compose" && showComposeForm && (
        <form
          onSubmit={submit}
          className="space-y-3 border border-ctrl-border bg-ctrl-panel p-4"
        >
          {editingId && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-ctrl-border">
              <p className="font-mono text-[10px] tracking-[1.5px] uppercase text-ctrl-accent">
                {viewOnly ? "Report z minulého cyklu — jen zobrazení" : "Úprava odeslaného reportu"}
              </p>
              <button
                type="button"
                onClick={cancelEdit}
                className="font-mono text-[9px] tracking-[1.2px] uppercase py-1 px-2 border border-ctrl-border text-ctrl-text2"
              >
                {viewOnly ? "Zavřít" : "Zrušit"}
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12px]">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">
                Období od
              </span>
              <input
                type="date"
                className={inputCls}
                value={form.period_from}
                onChange={(e) =>
                  setForm((f) => ({ ...f, period_from: e.target.value }))
                }
                disabled={viewOnly}
                required
              />
            </label>
            <label className="block text-[12px]">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">
                Období do
              </span>
              <input
                type="date"
                className={inputCls}
                value={form.period_to}
                onChange={(e) =>
                  setForm((f) => ({ ...f, period_to: e.target.value }))
                }
                disabled={viewOnly}
                required
              />
            </label>
          </div>
          {[
            ["completed", "1 Co jsem dokončil/a"],
            ["in_progress", "2 Na čem právě pracuji (a kdy to bude hotové)"],
            ["planned", "3 Co plánuji na další 2 týdny"],
            ["blockers", "4 Co potřebuji / kde se zasekávám"],
            ["metrics", "5 Výsledky a čísla"],
            ["note", "6 Nápad nebo poznámka (nepovinné)"],
          ].map(([key, label]) => (
            <label key={key} className="block text-[12px]">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">
                {label}
              </span>
              <textarea
                className={areaCls}
                value={form[key]}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [key]: e.target.value }))
                }
                disabled={viewOnly}
                required={!viewOnly && key !== "note"}
              />
            </label>
          ))}
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">
              Odhad odpracovaných hodin
            </span>
            <input
              type="number"
              min="0"
              step="0.5"
              className={inputCls}
              value={form.hours_estimate}
              onChange={(e) =>
                setForm((f) => ({ ...f, hours_estimate: e.target.value }))
              }
              disabled={viewOnly}
            />
          </label>
          {recipientPicker}
          {!viewOnly && (
          <button
            type="submit"
            disabled={submitting}
            className="border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50"
          >
            {submitting
              ? "Ukládám…"
              : editingId
                ? "Uložit změny"
                : "Odeslat report"}
          </button>
          )}
        </form>
      )}

      {tab === "compose" && (
        <div className="mt-4 border border-ctrl-border">
          <div className="px-3 py-2 border-b border-ctrl-border font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
            Odeslané
          </div>
          {loading ? (
            <p className="p-3 font-mono text-[10px] text-ctrl-text2">Načítám…</p>
          ) : sent.length === 0 ? (
            <p className="p-3 font-mono text-[10px] text-ctrl-text2">
              Zatím žádné odeslané reporty.
            </p>
          ) : (
            sent.map((r, i) => {
              const recipients = r.work_report_recipients || [];
              const readCount = recipients.filter((x) => x.read_at).length;
              const names = recipients
                .map(
                  (x) =>
                    (members || []).find(
                      (m) => String(m.id) === String(x.recipient_id),
                    )?.name,
                )
                .filter(Boolean);
              return (
                <div
                  key={r.id}
                  className={cn(
                    "p-3",
                    i < sent.length - 1 && "border-b border-ctrl-border",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold">
                        {r.period_from} – {r.period_to}
                      </div>
                      <div className="font-mono text-[9px] text-ctrl-text2">
                        {new Date(r.created_at).toLocaleString("cs-CZ")} ·{" "}
                        {recipients.length} příjemců · přečteno {readCount}/
                        {recipients.length}
                        {names.length ? ` · ${names.join(", ")}` : ""}
                      </div>
                      <p className="text-[12px] text-ctrl-text2 mt-1 line-clamp-2">
                        {r.completed}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEdit(r)}
                      className="shrink-0 font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 border border-ctrl-accent text-ctrl-accent"
                    >
                      {reportIsEditable(r.created_at) ? "Upravit" : "Zobrazit"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "inbox" && (
        <div className="space-y-3">
          <select
            className={inputCls}
            value={filterAuthor}
            onChange={(e) => setFilterAuthor(e.target.value)}
          >
            <option value="all">Všichni odesílatelé</option>
            {authors.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <div className="border border-ctrl-border">
            {filteredReceived.length === 0 ? (
              <p className="p-3 font-mono text-[10px] text-ctrl-text2">
                Žádné přijaté reporty.
              </p>
            ) : (
              filteredReceived.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => !r.read_at && markRead(r.id)}
                  className={cn(
                    "w-full text-left p-3",
                    i < filteredReceived.length - 1 &&
                      "border-b border-ctrl-border",
                    !r.read_at && "bg-[rgba(42,107,255,0.06)]",
                  )}
                >
                  <div className="flex justify-between gap-2">
                    <div className="text-[13px] font-semibold">
                      {r.author?.name || "Člen"}
                    </div>
                    <span className="font-mono text-[9px] text-ctrl-text3">
                      {r.read_at ? "Přečteno" : "Nepřečteno"}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-ctrl-text2">
                    {r.period_from} – {r.period_to} ·{" "}
                    {new Date(r.created_at).toLocaleString("cs-CZ")}
                  </div>
                  <div className="mt-2 space-y-1 text-[12px] text-ctrl-text2">
                    <p>
                      <span className="text-ctrl-text3">Dokončeno:</span>{" "}
                      {r.completed}
                    </p>
                    <p>
                      <span className="text-ctrl-text3">Právě:</span>{" "}
                      {r.in_progress}
                    </p>
                    <p>
                      <span className="text-ctrl-text3">Plán:</span> {r.planned}
                    </p>
                    <p>
                      <span className="text-ctrl-text3">Blokace:</span>{" "}
                      {r.blockers}
                    </p>
                    <p>
                      <span className="text-ctrl-text3">Čísla:</span> {r.metrics}
                    </p>
                    {r.note && (
                      <p>
                        <span className="text-ctrl-text3">Poznámka:</span>{" "}
                        {r.note}
                      </p>
                    )}
                    {r.hours_estimate != null && (
                      <p>
                        <span className="text-ctrl-text3">Hodiny:</span>{" "}
                        {r.hours_estimate}
                      </p>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
