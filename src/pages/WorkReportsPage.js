import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { cn } from "../lib/utils";
import { Sec } from "../components/ui/Sec";
import { useAppData } from "../context/AppDataContext";
import { getEffectiveLayer } from "../lib/permissions";
import { defaultPeriodFrom } from "../lib/workReports";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none focus:border-ctrl-accent";
const areaCls = cn(inputCls, "min-h-[72px] resize-y");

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

export function WorkReportsPage() {
  const { profile, members } = useAppData();
  const [tab, setTab] = useState("compose");
  const [sent, setSent] = useState([]);
  const [received, setReceived] = useState([]);
  const [filterAuthor, setFilterAuthor] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const suggested = useMemo(
    () => leaderIdsForProfile(profile, members),
    [profile, members],
  );

  const [form, setForm] = useState(() => ({
    period_from: defaultPeriodFrom(null),
    period_to: new Date().toISOString().slice(0, 10),
    completed: "",
    in_progress: "",
    planned: "",
    blockers: "",
    metrics: "",
    note: "",
    hours_estimate: "",
    recipients: suggested.slice(0, 1),
  }));

  const load = useCallback(async () => {
    if (!profile?.id) return;
    setLoading(true);
    const [{ data: mine }, { data: inbox }] = await Promise.all([
      supabase
        .from("work_reports")
        .select("*, work_report_recipients(recipient_id, read_at)")
        .eq("author_id", profile.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("work_report_recipients")
        .select("read_at, report_id, work_reports(*)")
        .eq("recipient_id", profile.id),
    ]);

    setSent(mine || []);
    const recv = (inbox || [])
      .map((row) => {
        const report = row.work_reports;
        if (!report) return null;
        const author = (members || []).find((m) => String(m.id) === String(report.author_id));
        return {
          ...report,
          read_at: row.read_at,
          author: author ? { name: author.name, role: author.role } : null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    setReceived(recv);

    const last = (mine || [])[0]?.created_at;
    setForm((f) => ({
      ...f,
      period_from: defaultPeriodFrom(last),
      recipients: f.recipients?.length ? f.recipients : suggested.slice(0, 1),
    }));
    setLoading(false);
  }, [profile?.id, suggested, members]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.recipients.length) {
      setError("Vyber alespoň jednoho příjemce.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const row = {
      author_id: profile.id,
      period_from: form.period_from,
      period_to: form.period_to,
      completed: form.completed.trim(),
      in_progress: form.in_progress.trim(),
      planned: form.planned.trim(),
      blockers: form.blockers.trim(),
      metrics: form.metrics.trim(),
      note: form.note.trim(),
      hours_estimate: form.hours_estimate === "" ? null : Number(form.hours_estimate),
    };
    const { data: created, error: insErr } = await supabase
      .from("work_reports")
      .insert([row])
      .select("*")
      .single();
    if (insErr) {
      setError(insErr.message);
      setSubmitting(false);
      return;
    }
    const links = form.recipients.map((id) => ({
      report_id: created.id,
      recipient_id: id,
    }));
    const { error: linkErr } = await supabase
      .from("work_report_recipients")
      .insert(links);
    if (linkErr) {
      setError(linkErr.message);
      setSubmitting(false);
      return;
    }

    const notifs = form.recipients.map((rid) => ({
      user_target: rid,
      type: "work_report",
      title: "Nový pracovní report",
      body: `${profile.name} poslal/a report za ${form.period_from} – ${form.period_to}`,
      created_by: profile.id,
      ref_id: created.id,
    }));
    await supabase.from("notifications").insert(notifs);

    setSubmitting(false);
    setTab("sent");
    setForm((f) => ({
      ...f,
      completed: "",
      in_progress: "",
      planned: "",
      blockers: "",
      metrics: "",
      note: "",
      hours_estimate: "",
      period_from: defaultPeriodFrom(created.created_at),
      period_to: new Date().toISOString().slice(0, 10),
    }));
    load();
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

  return (
    <div className="animate-fade-in max-w-[820px]">
      <Sec>PRACOVNÍ REPORTY</Sec>
      <p className="text-xs text-ctrl-text2 mb-4 leading-relaxed">
        Jméno a role z profilu: <strong>{profile?.name}</strong>
        {profile?.role ? ` · ${profile.role}` : ""}. Report vidí jen ty, příjemci a admin.
      </p>

      <div className="flex gap-0 mb-4 border-b border-ctrl-border">
        {[
          { id: "compose", label: "Nový" },
          { id: "sent", label: "Odeslané" },
          { id: "inbox", label: "Přijaté" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "py-2 px-4 font-mono text-[10px] tracking-[2px] uppercase border-b-2 -mb-px",
              tab === t.id
                ? "text-ctrl-accent border-ctrl-accent"
                : "text-ctrl-text2 border-transparent",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="font-mono text-[10px] text-ctrl-danger mb-3">{error}</p>}

      {tab === "compose" && (
        <form onSubmit={submit} className="space-y-3 border border-ctrl-border bg-ctrl-panel p-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12px]">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Období od</span>
              <input type="date" className={inputCls} value={form.period_from} onChange={(e) => setForm((f) => ({ ...f, period_from: e.target.value }))} required />
            </label>
            <label className="block text-[12px]">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Období do</span>
              <input type="date" className={inputCls} value={form.period_to} onChange={(e) => setForm((f) => ({ ...f, period_to: e.target.value }))} required />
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
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">{label}</span>
              <textarea className={areaCls} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} required={key !== "note"} />
            </label>
          ))}
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Odhad odpracovaných hodin</span>
            <input type="number" min="0" step="0.5" className={inputCls} value={form.hours_estimate} onChange={(e) => setForm((f) => ({ ...f, hours_estimate: e.target.value }))} />
          </label>
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Příjemci</span>
            <select
              multiple
              className={cn(inputCls, "min-h-[120px]")}
              value={form.recipients.map(String)}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  recipients: [...e.target.selectedOptions].map((o) => o.value),
                }))
              }
            >
              {(members || [])
                .filter((m) => String(m.id) !== String(profile.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {suggested.includes(m.id) ? " · vedoucí" : ""}
                  </option>
                ))}
            </select>
          </label>
          <button type="submit" disabled={submitting} className="border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50">
            {submitting ? "Odesílám…" : "Odeslat report"}
          </button>
        </form>
      )}

      {tab === "sent" && (
        <div className="border border-ctrl-border">
          {loading ? (
            <p className="p-3 font-mono text-[10px] text-ctrl-text2">Načítám…</p>
          ) : sent.length === 0 ? (
            <p className="p-3 font-mono text-[10px] text-ctrl-text2">Zatím žádné odeslané reporty.</p>
          ) : (
            sent.map((r, i) => {
              const recipients = r.work_report_recipients || [];
              const readCount = recipients.filter((x) => x.read_at).length;
              return (
                <div key={r.id} className={cn("p-3", i < sent.length - 1 && "border-b border-ctrl-border")}>
                  <div className="text-[13px] font-semibold">
                    {r.period_from} – {r.period_to}
                  </div>
                  <div className="font-mono text-[9px] text-ctrl-text2">
                    {new Date(r.created_at).toLocaleString("cs-CZ")} · přečteno {readCount}/{recipients.length}
                  </div>
                  <p className="text-[12px] text-ctrl-text2 mt-1 line-clamp-2">{r.completed}</p>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "inbox" && (
        <div className="space-y-3">
          <select className={inputCls} value={filterAuthor} onChange={(e) => setFilterAuthor(e.target.value)}>
            <option value="all">Všichni odesílatelé</option>
            {authors.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <div className="border border-ctrl-border">
            {filteredReceived.length === 0 ? (
              <p className="p-3 font-mono text-[10px] text-ctrl-text2">Žádné přijaté reporty.</p>
            ) : (
              filteredReceived.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => !r.read_at && markRead(r.id)}
                  className={cn(
                    "w-full text-left p-3",
                    i < filteredReceived.length - 1 && "border-b border-ctrl-border",
                    !r.read_at && "bg-[rgba(42,107,255,0.06)]",
                  )}
                >
                  <div className="flex justify-between gap-2">
                    <div className="text-[13px] font-semibold">{r.author?.name || "Člen"}</div>
                    <span className="font-mono text-[9px] text-ctrl-text3">
                      {r.read_at ? "Přečteno" : "Nepřečteno"}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-ctrl-text2">
                    {r.period_from} – {r.period_to} · {new Date(r.created_at).toLocaleString("cs-CZ")}
                  </div>
                  <div className="mt-2 space-y-1 text-[12px] text-ctrl-text2">
                    <p><span className="text-ctrl-text3">Dokončeno:</span> {r.completed}</p>
                    <p><span className="text-ctrl-text3">Právě:</span> {r.in_progress}</p>
                    <p><span className="text-ctrl-text3">Plán:</span> {r.planned}</p>
                    <p><span className="text-ctrl-text3">Blokace:</span> {r.blockers}</p>
                    <p><span className="text-ctrl-text3">Čísla:</span> {r.metrics}</p>
                    {r.note && <p><span className="text-ctrl-text3">Poznámka:</span> {r.note}</p>}
                    {r.hours_estimate != null && (
                      <p><span className="text-ctrl-text3">Hodiny:</span> {r.hours_estimate}</p>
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
