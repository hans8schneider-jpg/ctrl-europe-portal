import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";
import { DocumentFieldMapper } from "./DocumentFieldMapper";
import { DOC_KIND_LABELS, FORM_SCHEMAS, SIGN_STATUS_LABELS } from "../lib/documentForms";
import {
  DOC_CATEGORIES,
  audienceMembersForTemplate,
  categoryLabel,
  isCompleteStatus,
  resolveTemplateUrl,
  uploadTemplatePdf,
} from "../lib/documentSigning";
import { loadPdfDocument } from "../lib/pdfjs";
import { ALL_BUCKETS } from "../constants/buckets";
import { useAppData } from "../context/AppDataContext";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none focus:border-ctrl-accent";

const categoryOptions = DOC_CATEGORIES.filter((c) => c.id !== "all");
const kindOptions = Object.entries(DOC_KIND_LABELS).map(([id, label]) => ({ id, label }));
const schemaOptions = Object.entries(FORM_SCHEMAS).map(([id, s]) => ({ id, label: s.label }));

async function adminAction(body) {
  const { data, error } = await supabase.functions.invoke("admin-document-action", { body });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.message || "Akce selhala.");
  return data;
}

export function AdminDocumentsPanel({ profile }) {
  const { members } = useAppData();
  const [templates, setTemplates] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [fields, setFields] = useState([]);
  const [pageCount, setPageCount] = useState(1);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "zakladni",
    doc_kind: "sign",
    form_schema: "vstupni",
    audience_type: "all",
    audience_buckets: [],
    audience_member_ids: [],
    auto_assign_new_members: false,
    deadline_at: "",
    allows_revoke: false,
    file: null,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [{ data: rows, error: tplErr }, { data: sigs, error: sigErr }] =
      await Promise.all([
        supabase.from("document_templates").select("*").order("sort_order"),
        supabase
          .from("document_signatures")
          .select("*, profiles!profile_id(name)")
          .order("signed_at", { ascending: false }),
      ]);
    if (tplErr || sigErr) {
      setError(tplErr?.message || sigErr?.message || "Načtení selhalo.");
      setLoading(false);
      return;
    }
    setTemplates(rows || []);
    setEvents(sigs || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const eventsByTemplate = useMemo(() => {
    const map = {};
    for (const e of events) {
      if (!map[e.template_id]) map[e.template_id] = [];
      map[e.template_id].push(e);
    }
    return map;
  }, [events]);

  const openEditor = async (template) => {
    setDetail(null);
    setEditing(template);
    setFields(Array.isArray(template.fields) ? template.fields : []);
    setPageCount(template.page_count || 1);
    setError(null);
    try {
      setPreviewUrl(await resolveTemplateUrl(template.storage_path));
    } catch (err) {
      setPreviewUrl(null);
      setError(err?.message || "PDF se nepodařilo načíst.");
    }
  };

  const openDetail = (template) => {
    setEditing(null);
    setDetail(template);
  };

  const saveFields = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    const { error: updErr } = await supabase
      .from("document_templates")
      .update({ fields, page_count: pageCount, updated_at: new Date().toISOString() })
      .eq("id", editing.id);
    setSaving(false);
    if (updErr) return setError(updErr.message);
    setTemplates((prev) =>
      prev.map((t) => (t.id === editing.id ? { ...t, fields, page_count: pageCount } : t)),
    );
    setEditing((prev) => (prev ? { ...prev, fields, page_count: pageCount } : prev));
  };

  const saveMeta = async (template, patch) => {
    const { data, error: updErr } = await supabase
      .from("document_templates")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", template.id)
      .select("*")
      .single();
    if (updErr) {
      setError(updErr.message);
      return;
    }
    setTemplates((prev) => prev.map((t) => (t.id === template.id ? data : t)));
    if (detail?.id === template.id) setDetail(data);
  };

  const createTemplate = async (e) => {
    e.preventDefault();
    if (!form.file || !form.title.trim()) {
      setError("Vyplň název a vyber PDF.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      let pages = 1;
      try {
        const buf = await form.file.arrayBuffer();
        const pdf = await loadPdfDocument({ data: new Uint8Array(buf) });
        pages = pdf.numPages || 1;
      } catch {
        pages = 1;
      }
      const id = crypto.randomUUID();
      const storagePath = await uploadTemplatePdf(id, form.file);
      const row = {
        id,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        doc_kind: form.doc_kind,
        form_schema: form.doc_kind === "ack" || form.doc_kind === "read" ? null : form.form_schema,
        audience_type: form.audience_type,
        audience_buckets: form.audience_buckets,
        audience_member_ids: form.audience_member_ids,
        auto_assign_new_members: form.auto_assign_new_members,
        deadline_at: form.deadline_at || null,
        allows_revoke: form.allows_revoke,
        storage_path: storagePath,
        page_count: pages,
        fields: [],
        active: true,
        version: 1,
        sort_order: (templates.at(-1)?.sort_order || 0) + 10,
        created_by: profile?.id || null,
      };
      const { data, error: insErr } = await supabase
        .from("document_templates")
        .insert([row])
        .select("*")
        .single();
      if (insErr) throw insErr;
      setTemplates((prev) => [...prev, data]);
      setForm((f) => ({ ...f, title: "", description: "", file: null }));
      openEditor(data);
    } catch (err) {
      setError(err?.message || "Nahrání selhalo.");
    } finally {
      setUploading(false);
    }
  };

  if (editing) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Sec className="!mb-1">MAPOVÁNÍ POLÍ</Sec>
            <h3 className="text-[15px] font-semibold">{editing.title}</h3>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(null)} className="font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 border border-ctrl-border text-ctrl-text2">
              Zpět
            </button>
            <button type="button" onClick={saveFields} disabled={saving} className="font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 bg-ctrl-accent text-white disabled:opacity-50">
              {saving ? "Ukládám…" : "Uložit pole"}
            </button>
          </div>
        </div>
        {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}
        {previewUrl ? (
          <DocumentFieldMapper
            sourceUrl={previewUrl}
            fields={fields}
            onChange={setFields}
            pageCount={pageCount}
            onPageCount={setPageCount}
          />
        ) : (
          <p className="font-mono text-[10px] text-ctrl-text2">Načítám PDF…</p>
        )}
      </div>
    );
  }

  if (detail) {
    const rows = eventsByTemplate[detail.id] || [];
    const version = Number(detail.version || 1);
    const audience = audienceMembersForTemplate(detail, members);
    const latestByProfile = {};
    for (const ev of rows) {
      if (!ev.profile_id) continue;
      const prev = latestByProfile[ev.profile_id];
      if (!prev || Number(ev.template_version || 0) > Number(prev.template_version || 0)) {
        latestByProfile[ev.profile_id] = ev;
      } else if (
        Number(ev.template_version || 0) === Number(prev.template_version || 0) &&
        new Date(ev.signed_at || ev.agreed_at || 0) > new Date(prev.signed_at || prev.agreed_at || 0)
      ) {
        latestByProfile[ev.profile_id] = ev;
      }
    }

    const overviewRows = [];
    const seenProfiles = new Set();
    for (const m of audience) {
      seenProfiles.add(String(m.id));
      const ev = latestByProfile[m.id];
      const current =
        ev && Number(ev.template_version || 0) >= version ? ev : null;
      let status = "pending";
      if (current) {
        if (isCompleteStatus(current.status) || current.status === "revoked") {
          status = current.status;
        } else {
          status = current.status;
        }
      } else if (ev && isCompleteStatus(ev.status) && Number(ev.template_version || 0) < version) {
        status = "pending";
      }
      overviewRows.push({
        key: `p-${m.id}`,
        name: m.name || "—",
        status,
        event: current,
        profileId: m.id,
        when: current?.signed_at || current?.agreed_at || null,
        sha: current?.pdf_sha256 || null,
        version: current?.template_version || version,
      });
    }
    // External / orphan events (no profile or not in audience)
    for (const ev of rows) {
      if (ev.profile_id && seenProfiles.has(String(ev.profile_id))) continue;
      overviewRows.push({
        key: `e-${ev.id}`,
        name: ev.profiles?.name || ev.typed_full_name || ev.external_name || ev.external_email || "—",
        status: ev.status,
        event: ev,
        profileId: ev.profile_id || null,
        when: ev.signed_at || ev.agreed_at || null,
        sha: ev.pdf_sha256 || null,
        version: ev.template_version,
      });
    }
    overviewRows.sort((a, b) => {
      const order = {
        pending: 0,
        awaiting_guardian: 1,
        awaiting_cosigner: 2,
        signed: 3,
        approved: 4,
        acknowledged: 5,
        revoked: 6,
      };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9);
    });

    const mappedCount = Array.isArray(detail.fields) ? detail.fields.length : 0;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Sec className="!mb-1">PŘEHLED PODPISŮ</Sec>
            <h3 className="text-[15px] font-semibold">{detail.title} · v{detail.version}</h3>
          </div>
          <button type="button" onClick={() => setDetail(null)} className="font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 border border-ctrl-border text-ctrl-text2">
            Zpět
          </button>
        </div>

        {mappedCount === 0 && detail.doc_kind !== "ack" && detail.doc_kind !== "read" && (
          <p className="font-mono text-[10px] text-ctrl-warning leading-relaxed">
            Pole PDF ještě nejsou namapovaná — otevři Mapovat a umísti jméno / datum / adresu na správná místa šablony.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border border-ctrl-border p-3">
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Typ</span>
            <select className={inputCls} value={detail.doc_kind} onChange={(e) => saveMeta(detail, { doc_kind: e.target.value })}>
              {kindOptions.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Formulář</span>
            <select className={inputCls} value={detail.form_schema || ""} onChange={(e) => saveMeta(detail, { form_schema: e.target.value || null })}>
              <option value="">—</option>
              {schemaOptions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Kdo má podepsat</span>
            <select className={inputCls} value={detail.audience_type || "all"} onChange={(e) => saveMeta(detail, { audience_type: e.target.value })}>
              <option value="all">Všichni</option>
              <option value="bucket">Buňka</option>
              <option value="members">Konkrétní lidé</option>
              <option value="new_members">Noví členové (auto)</option>
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Termín</span>
            <input type="date" className={inputCls} value={detail.deadline_at ? String(detail.deadline_at).slice(0, 10) : ""} onChange={(e) => saveMeta(detail, { deadline_at: e.target.value || null })} />
          </label>
          {(detail.audience_type === "bucket") && (
            <label className="block text-[12px] md:col-span-2">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Buňky</span>
              <select multiple className={cn(inputCls, "min-h-[90px]")} value={detail.audience_buckets || []} onChange={(e) => saveMeta(detail, { audience_buckets: [...e.target.selectedOptions].map((o) => o.value) })}>
                {ALL_BUCKETS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
          )}
          {(detail.audience_type === "members") && (
            <label className="block text-[12px] md:col-span-2">
              <span className="font-mono text-[9px] uppercase text-ctrl-text2 block mb-1">Členové</span>
              <select multiple className={cn(inputCls, "min-h-[120px]")} value={(detail.audience_member_ids || []).map(String)} onChange={(e) => saveMeta(detail, { audience_member_ids: [...e.target.selectedOptions].map((o) => o.value) })}>
                {(members || []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          )}
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={Boolean(detail.allows_revoke)} onChange={(e) => saveMeta(detail, { allows_revoke: e.target.checked })} />
            Povolit odvolání
          </label>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={Boolean(detail.auto_assign_new_members)} onChange={(e) => saveMeta(detail, { auto_assign_new_members: e.target.checked })} />
            Auto novým členům
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="font-mono text-[9px] uppercase tracking-[1px] py-1.5 px-2.5 border border-ctrl-accent text-ctrl-accent" onClick={async () => {
            try {
              const data = await adminAction({ action: "bump_version", templateId: detail.id });
              setDetail(data.template);
              setTemplates((prev) => prev.map((t) => (t.id === detail.id ? data.template : t)));
            } catch (err) {
              setError(err.message);
            }
          }}>
            Nová verze (všichni znovu)
          </button>
          {detail.doc_kind === "external" && (
            <div className="flex flex-wrap gap-2 items-end">
              <input className={inputCls} placeholder="E-mail externisty" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
              <input className={inputCls} placeholder="Jméno" value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
              <button type="button" className="font-mono text-[9px] uppercase tracking-[1px] py-1.5 px-2.5 bg-ctrl-accent text-white" onClick={async () => {
                try {
                  await adminAction({ action: "invite_external", templateId: detail.id, externalEmail: inviteEmail, externalName: inviteName });
                  setInviteEmail("");
                  setInviteName("");
                  load();
                } catch (err) {
                  setError(err.message);
                }
              }}>
                Poslat odkaz
              </button>
            </div>
          )}
        </div>

        {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}

        <div className="border border-ctrl-border max-h-[420px] overflow-y-auto">
          {overviewRows.length === 0 ? (
            <p className="p-3 font-mono text-[10px] text-ctrl-text2">
              Zatím žádné záznamy. U audience „konkrétní lidé / buňka“ se tu ukážou i nepodepsaní jako Čeká.
            </p>
          ) : (
            <ul>
              {overviewRows.map((row, i) => (
                <li key={row.key} className={cn("flex flex-wrap items-center gap-2 py-2.5 px-3 text-[12px]", i < overviewRows.length - 1 && "border-b border-ctrl-border")}>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{row.name}</div>
                    <div className="font-mono text-[9px] text-ctrl-text2">
                      {SIGN_STATUS_LABELS[row.status] || row.status} · v{row.version}
                      {row.when ? ` · ${new Date(row.when).toLocaleString("cs-CZ")}` : ""}
                      {row.sha ? ` · ${row.sha.slice(0, 12)}…` : ""}
                    </div>
                  </div>
                  {["pending", "awaiting_guardian", "awaiting_cosigner"].includes(row.status) && (
                    <button
                      type="button"
                      className="font-mono text-[9px] uppercase tracking-[1px] py-1 px-2 border border-ctrl-border text-ctrl-text2"
                      onClick={async () => {
                        try {
                          if (row.event?.id) {
                            await adminAction({ action: "remind", eventId: row.event.id });
                          } else if (row.profileId) {
                            await adminAction({
                              action: "remind_member",
                              templateId: detail.id,
                              profileId: row.profileId,
                            });
                          }
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                    >
                      Připomenout
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Sec>DOKUMENTY K PODPISU</Sec>
        <p className="text-xs text-ctrl-text2 leading-relaxed mb-4">
          Šablony, mapování polí, přiřazení a přehled stavů. Finální PDF se neukládá — jen audit + hash.
          Po nahrání PDF vždy namapuj pole (Mapovat), jinak se údaje do šablony nedoplní.
        </p>
        <form onSubmit={createTemplate} className="border border-ctrl-border bg-ctrl-bg2/20 p-4 space-y-3">
          <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">Nová šablona</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input className={inputCls} placeholder="Název" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
            <select className={inputCls} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
              {categoryOptions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <select className={inputCls} value={form.doc_kind} onChange={(e) => setForm((f) => ({ ...f, doc_kind: e.target.value }))}>
              {kindOptions.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            <select className={inputCls} value={form.form_schema} onChange={(e) => setForm((f) => ({ ...f, form_schema: e.target.value }))}>
              {schemaOptions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <input className={inputCls} placeholder="Popis" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => setForm((f) => ({ ...f, file: e.target.files?.[0] || null }))} required />
          <button type="submit" disabled={uploading} className="border-0 py-2 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50">
            {uploading ? "Nahrávám…" : "Nahrát šablonu"}
          </button>
        </form>
      </div>

      {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}

      {loading ? (
        <p className="font-mono text-[10px] text-ctrl-text2">Načítám…</p>
      ) : (
        <div className="border border-ctrl-border">
          {templates.map((tpl, i) => (
            <div key={tpl.id} className={cn("flex flex-wrap items-center gap-2 py-3 px-3", i < templates.length - 1 && "border-b border-ctrl-border")}>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-semibold truncate">{tpl.title}</div>
                <div className="font-mono text-[9px] text-ctrl-text2">
                  {DOC_KIND_LABELS[tpl.doc_kind] || tpl.doc_kind} · {categoryLabel(tpl.category)} · v{tpl.version} · {(eventsByTemplate[tpl.id] || []).length} záznamů · {tpl.active ? "aktivní" : "skrytá"}
                </div>
              </div>
              <button type="button" onClick={() => openDetail(tpl)} className="font-mono text-[9px] uppercase tracking-[1px] py-1 px-2 border border-ctrl-border text-ctrl-text2">Přehled</button>
              <button type="button" onClick={() => openEditor(tpl)} className="font-mono text-[9px] uppercase tracking-[1px] py-1 px-2 border border-ctrl-accent text-ctrl-accent">Mapovat</button>
              <button type="button" onClick={() => saveMeta(tpl, { active: !tpl.active })} className="font-mono text-[9px] uppercase tracking-[1px] py-1 px-2 border border-ctrl-border text-ctrl-text2">
                {tpl.active ? "Skrýt" : "Aktivovat"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
