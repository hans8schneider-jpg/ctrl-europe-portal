import { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { formatDate } from "../lib/format";
import { ROLE_LABELS } from "../constants/roles";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  auditChangeRows,
} from "../lib/adminAudit";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";

const fieldCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 px-2.5 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg";

const selectCls = cn(fieldCls, "cursor-pointer text-ctrl-text2 text-xs");

const ACTION_CLS = {
  create: "bg-[rgb(var(--ctrl-success)/0.12)] text-ctrl-success",
  update: "bg-[rgb(var(--ctrl-accent)/0.12)] text-ctrl-accent",
  delete: "bg-ctrl-danger/20 text-ctrl-danger",
  send: "bg-[rgb(var(--ctrl-warning)/0.15)] text-ctrl-warning",
  invite: "bg-[rgba(0,212,255,0.12)] text-ctrl-info",
  remind: "bg-ctrl-panel2 text-ctrl-text2",
};

export function AdminAuditPanel() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [entity, setEntity] = useState("");
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    supabase
      .from("admin_audit_log")
      .select(
        "id, created_at, actor_id, actor_name, actor_layer, action, entity_type, entity_id, entity_label, summary, changes",
      )
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError) {
          setError("Evidenci se nepodařilo načíst.");
          setRows([]);
        } else {
          setError(null);
          setRows(data || []);
        }
        setLoading(false);
      });

    const channel = supabase
      .channel("admin-audit-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "admin_audit_log" },
        (payload) => {
          const row = payload.new;
          if (!row?.id) return;
          setRows((prev) => {
            if (prev.some((item) => String(item.id) === String(row.id))) return prev;
            return [row, ...prev].slice(0, 300);
          });
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (entity && row.entity_type !== entity) return false;
      if (!q) return true;
      const hay = [
        row.summary,
        row.actor_name,
        row.entity_label,
        AUDIT_ENTITY_LABELS[row.entity_type],
        AUDIT_ACTION_LABELS[row.action],
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, query, entity]);

  return (
    <div>
      <Sec>Evidence administrátorských operací</Sec>
      <p className="text-[13px] text-ctrl-text2 mb-4 leading-relaxed max-w-[640px]">
        Záznam toho, kdo v portálu co změnil. Záznamy se ukládají samy a nejde je
        upravit ani smazat.
      </p>

      <div className="bg-ctrl-panel border border-ctrl-border p-3 mb-3 rounded-xl grid gap-2 min-[700px]:grid-cols-[minmax(0,1fr)_180px]">
        <input
          type="search"
          className={fieldCls}
          placeholder="Hledat podle jména, shrnutí..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className={selectCls}
          value={entity}
          aria-label="Typ záznamu"
          onChange={(e) => setEntity(e.target.value)}
        >
          <option value="">Všechny typy</option>
          {Object.entries(AUDIT_ENTITY_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <p className="text-[11px] text-ctrl-text2">Načítám evidenci...</p>
      )}
      {error && <p className="text-[13px] text-ctrl-danger">{error}</p>}
      {!loading && !error && filtered.length === 0 && (
        <p className="text-[13px] text-ctrl-text2">
          {rows.length === 0
            ? "Zatím žádné záznamy. Objeví se po první změně v administraci."
            : "Nic neodpovídá filtrům."}
        </p>
      )}

      <div className="space-y-2">
        {filtered.map((row) => {
          const open = String(openId) === String(row.id);
          const changes = auditChangeRows(row.changes);
          return (
            <div
              key={row.id}
              className="bg-ctrl-panel border border-ctrl-border rounded-xl overflow-hidden"
            >
              <button
                type="button"
                className="w-full text-left px-4 py-3 max-[900px]:px-3.5 hover:bg-ctrl-bg2/40 transition-colors"
                onClick={() => setOpenId(open ? null : row.id)}
              >
                <div className="flex items-start gap-3 flex-wrap">
                  <span
                    className={cn(
                      "text-[11px] py-0.5 px-2 rounded-lg shrink-0",
                      ACTION_CLS[row.action] || "bg-ctrl-panel2 text-ctrl-text2",
                    )}
                  >
                    {AUDIT_ACTION_LABELS[row.action] || row.action}
                  </span>
                  <span className="text-[11px] py-0.5 px-2 rounded-lg bg-ctrl-bg2 text-ctrl-text2 shrink-0">
                    {AUDIT_ENTITY_LABELS[row.entity_type] || row.entity_type}
                  </span>
                  <span className="text-[11px] text-ctrl-text3 ml-auto shrink-0">
                    {formatDate(row.created_at)}
                  </span>
                </div>
                <div className="text-[13px] font-semibold mt-2 leading-snug">
                  {row.summary}
                </div>
                <div className="text-[11px] text-ctrl-text2 mt-1">
                  {row.actor_name || "Neznámý uživatel"}
                  {row.actor_layer
                    ? ` · ${ROLE_LABELS[row.actor_layer] || row.actor_layer}`
                    : ""}
                </div>
              </button>
              {open && (
                <div className="px-4 pb-3.5 max-[900px]:px-3.5 border-t border-ctrl-border">
                  {changes.length === 0 ? (
                    <p className="text-[12px] text-ctrl-text2 pt-3">
                      Bez dalších podrobností.
                    </p>
                  ) : (
                    <div className="pt-3 space-y-2">
                      {changes.map((change) => (
                        <div
                          key={change.field}
                          className="grid gap-1 min-[700px]:grid-cols-[140px_minmax(0,1fr)] text-[12px]"
                        >
                          <div className="text-ctrl-text3">{change.label}</div>
                          <div className="text-ctrl-text2 break-words">
                            <span className="text-ctrl-text3">{change.from}</span>
                            {" → "}
                            <span className="text-ctrl-text">{change.to}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
