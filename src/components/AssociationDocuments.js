import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";
import { DocumentSignPanel } from "./DocumentSignPanel";
import { DOC_KIND_LABELS, SIGN_STATUS_LABELS } from "../lib/documentForms";
import {
  DOC_CATEGORIES,
  isCompleteStatus,
  latestEventForTemplate,
  normalizeSearch,
} from "../lib/documentSigning";

function IconPdf({ className = "w-4 h-4" }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M10 13h4" />
      <path d="M10 17h4" />
      <path d="M10 9h1" />
    </svg>
  );
}

function IconSearch({ className = "w-3.5 h-3.5" }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function statusBadge(event, kind) {
  if (!event) {
    if (kind === "ack" || kind === "read") return { label: "Ke čtení", cls: "border-ctrl-border text-ctrl-text2" };
    return { label: "K PODPISU", cls: "border-ctrl-border text-ctrl-text2" };
  }
  const label = SIGN_STATUS_LABELS[event.status] || event.status;
  if (event.status === "awaiting_guardian" || event.status === "awaiting_cosigner") {
    return { label: label.toUpperCase(), cls: "border-ctrl-warning/40 text-ctrl-warning" };
  }
  if (event.status === "revoked") return { label: label.toUpperCase(), cls: "border-ctrl-danger/40 text-ctrl-danger" };
  if (isCompleteStatus(event.status)) return { label: label.toUpperCase(), cls: "border-ctrl-success/40 text-ctrl-success bg-ctrl-success/10" };
  return { label: label.toUpperCase(), cls: "border-ctrl-border text-ctrl-text2" };
}

function visibleForMember(template, profile) {
  if (!template?.active) return false;
  if (template.doc_kind === "external") return false;
  const audience = template.audience_type;
  if (audience === "all" || audience === "new_members") return true;
  if (audience === "bucket") {
    const buckets = template.audience_buckets || [];
    const mine = (profile?.memberships || []).map((m) => m.bucket);
    if (profile?.bucket) mine.push(profile.bucket);
    return buckets.some((b) => mine.includes(b));
  }
  if (audience === "members") {
    const ids = (template.audience_member_ids || []).map(String);
    return ids.includes(String(profile?.id));
  }
  return false;
}

export function AssociationDocuments({ className, profile }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [templates, setTemplates] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTemplate, setActiveTemplate] = useState(null);

  const load = useCallback(async () => {
    if (!profile?.id) return;
    setLoading(true);
    setError(null);
    const [{ data: tpls, error: tplErr }, { data: sigs, error: sigErr }] =
      await Promise.all([
        supabase
          .from("document_templates")
          .select("*")
          .eq("active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("document_signatures")
          .select("id,template_id,template_version,profile_id,status,agreed_at,signed_at,pdf_sha256")
          .eq("profile_id", profile.id),
      ]);
    if (tplErr || sigErr) {
      setError(tplErr?.message || sigErr?.message || "Dokumenty se nepodařilo načíst.");
      setLoading(false);
      return;
    }
    setTemplates((tpls || []).filter((t) => visibleForMember(t, profile)));
    setEvents(sigs || []);
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    return templates.filter((doc) => {
      if (category !== "all" && doc.category !== category) return false;
      if (!q) return true;
      return normalizeSearch([doc.title, doc.description, doc.doc_kind].join(" ")).includes(q);
    });
  }, [templates, category, query]);

  const doneCount = useMemo(
    () =>
      templates.filter((t) => {
        const ev = latestEventForTemplate(events, t.id);
        return ev && isCompleteStatus(ev.status) && Number(ev.template_version) >= Number(t.version || 1);
      }).length,
    [templates, events],
  );

  const activeEvent = activeTemplate
    ? latestEventForTemplate(events, activeTemplate.id)
    : null;

  return (
    <div className={cn(className)}>
      <Sec>Dokumenty spolku</Sec>
      <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed">
        Ke čtení / na vědomí, nebo k podpisu. Podepsané PDF přijde e-mailem a
        v portálu se neukládá — zůstane jen audit a otisk.
      </p>

      <div className="relative mb-2.5">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ctrl-text3">
          <IconSearch />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hledat dokument…"
          className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 pl-8 pr-3 text-[13px] font-sans outline-none focus:border-ctrl-accent rounded-lg"
        />
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {DOC_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={cn(
              "text-[11px] tracking-[1.2px] py-1 px-2 border transition-colors rounded-lg",
              category === item.id
                ? "border-ctrl-accent text-ctrl-accent bg-[rgb(var(--ctrl-accent)/0.08)]"
                : "border-ctrl-border text-ctrl-text2 hover:text-ctrl-text",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="max-h-[260px] overflow-y-auto border border-ctrl-border bg-ctrl-bg2/20 rounded-lg">
        {loading ? (
          <p className="px-3 py-6 text-center text-[11px] text-ctrl-text2">Načítám…</p>
        ) : error ? (
          <p className="px-3 py-6 text-center text-[11px] text-ctrl-danger">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-[11px] text-ctrl-text2">Nic nenalezeno.</p>
        ) : (
          <ul>
            {filtered.map((doc, i) => {
              const ev = latestEventForTemplate(events, doc.id);
              const needsResign =
                ev &&
                isCompleteStatus(ev.status) &&
                Number(ev.template_version || 0) < Number(doc.version || 1);
              const badge = needsResign
                ? { label: "Nová verze", cls: "border-ctrl-accent/40 text-ctrl-accent" }
                : statusBadge(ev, doc.doc_kind);
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTemplate(doc)}
                    className={cn(
                      "w-full flex items-center gap-2.5 py-2.5 px-2.5 text-left hover:bg-ctrl-bg2/60",
                      i < filtered.length - 1 && "border-b border-ctrl-border",
                    )}
                  >
                    <span className="w-8 h-8 flex items-center justify-center bg-ctrl-bg2 border border-ctrl-border shrink-0 text-ctrl-accent rounded-lg">
                      <IconPdf />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold truncate">{doc.title}</div>
                      <div className="text-[11px] text-ctrl-text2 truncate">
                        {DOC_KIND_LABELS[doc.doc_kind] || doc.doc_kind} · v{doc.version || 1}
                      </div>
                    </div>
                    <span className={cn("text-[11px] shrink-0 py-1 px-2 border rounded-lg", badge.cls)}>
                      {badge.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-2.5 text-[11px] text-ctrl-text3">
        {doneCount}/{templates.length} hotovo · {filtered.length} zobrazeno
      </p>

      {activeTemplate && (
        <DocumentSignPanel
          template={activeTemplate}
          profile={profile}
          existingEvent={
            activeEvent &&
            Number(activeEvent.template_version || 0) >= Number(activeTemplate.version || 1)
              ? activeEvent
              : null
          }
          onClose={() => setActiveTemplate(null)}
          onSigned={(row) => {
            setEvents((prev) => {
              const rest = prev.filter((e) => e.id !== row.id);
              return [...rest, row];
            });
          }}
        />
      )}
    </div>
  );
}
