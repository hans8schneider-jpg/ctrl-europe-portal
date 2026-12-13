import { useEffect, useState } from "react";
import { BUCKET_COLOR_PRESETS, bucketDotCls } from "../constants/buckets";
import { LOCKED_BUCKETS, retireBucket, saveBucket } from "../lib/bucketAdmin";
import { cn } from "../lib/utils";
import { useAppData } from "../context/AppDataContext";
import { supabase } from "../supabase";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]";

const selectCls = cn(inputCls, "cursor-pointer text-ctrl-text2 text-xs");

export function AdminBucketsPanel() {
  const { members, bucketCatalogVersion } = useAppData();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("team");
  const [colorId, setColorId] = useState(BUCKET_COLOR_PRESETS[0].id);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("buckets")
      .select("id, name, kind, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError) setError("Buňky se nepodařilo načíst.");
        else setRows(data || []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bucketCatalogVersion]);

  const active = rows.filter((row) => row.is_active !== false);

  const memberCount = (bucket) =>
    members.filter((member) => (member.memberships || []).some((row) => row.bucket === bucket)).length;

  const peopleLabel = (count) => {
    if (count === 1) return "1 člověk";
    if (count >= 2 && count <= 4) return `${count} lidé`;
    return `${count} lidí`;
  };

  const addBucket = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const result = await saveBucket({ name, kind, colorId, rows });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setRows((prev) => {
      const without = prev.filter((row) => row.id !== result.row.id && row.name !== result.row.name);
      return [...without, result.row].sort(
        (a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.name.localeCompare(b.name, "cs"),
      );
    });
    setName("");
    setKind("team");
    setNotice(`Buňka ${result.row.name} je přidaná.`);
  };

  const removeBucket = async (bucket) => {
    setDeleting(true);
    setError(null);
    setNotice(null);
    const result = await retireBucket(bucket, members);
    setDeleting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setRows((prev) => prev.map((row) => (row.name === bucket ? { ...row, is_active: false } : row)));
    setPendingDelete(null);
    setNotice(`Buňka ${bucket} je smazaná.`);
  };

  return (
    <div className="max-w-[760px]">
      <p className="text-[13px] text-ctrl-text2 mb-4">
        Novou buňku přidáš tady. Smazaná zmizí z menu a lidi z ní odejdou. Úkoly a zprávy zůstanou.
      </p>

      <form onSubmit={addBucket} className="bg-ctrl-panel border border-ctrl-border p-4 mb-4 max-[900px]:p-3.5">
        <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-3">Nová buňka</div>
        <div className="grid gap-3 min-[700px]:grid-cols-2">
          <label className="block">
            <span className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5 block">Název</span>
            <input
              className={inputCls}
              value={name}
              maxLength={40}
              disabled={saving}
              placeholder="Například Grafika"
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
                setNotice(null);
              }}
            />
          </label>
          <label className="block">
            <span className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5 block">Typ</span>
            <select
              className={selectCls}
              value={kind}
              disabled={saving}
              onChange={(e) => setKind(e.target.value)}
            >
              <option value="team">Týmová buňka</option>
              <option value="special">Orgán</option>
            </select>
          </label>
        </div>
        <div className="mt-3">
          <span className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5 block">Barva</span>
          <div className="flex flex-wrap gap-2">
            {BUCKET_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={cn(
                  "w-8 h-8 border flex items-center justify-center",
                  colorId === preset.id ? "border-ctrl-text" : "border-ctrl-border hover:border-ctrl-text2",
                )}
                aria-label={preset.label}
                title={preset.label}
                disabled={saving}
                onClick={() => setColorId(preset.id)}
              >
                <span className={cn("w-3.5 h-3.5", preset.dot_cls)} />
              </button>
            ))}
          </div>
        </div>
        <button
          type="submit"
          className="mt-4 border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={saving || !name.trim()}
        >
          {saving ? "Přidávám…" : "Přidat buňku"}
        </button>
      </form>

      {error && <p className="mb-3 text-[12px] font-mono text-ctrl-danger">{error}</p>}
      {notice && <p className="mb-3 text-[12px] font-mono text-ctrl-success">{notice}</p>}

      <div className="bg-ctrl-panel border border-ctrl-border">
        {loading ? (
          <p className="p-4 font-mono text-[10px] text-ctrl-text3">Načítám buňky…</p>
        ) : (
          active.map((row) => {
            const locked = LOCKED_BUCKETS.includes(row.name);
            const confirming = pendingDelete === row.name;
            return (
              <div key={row.id} className="px-4 py-3 border-b border-ctrl-border last:border-b-0 max-[900px]:px-3.5">
                <div className="flex items-center gap-3">
                  <span className={cn("w-2.5 h-2.5 shrink-0", bucketDotCls(row.name))} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold truncate">{row.name}</div>
                    <div className="font-mono text-[10px] text-ctrl-text2 mt-0.5">
                      {row.kind === "special" ? "Orgán" : "Týmová buňka"}
                      {" · "}
                      {peopleLabel(memberCount(row.name))}
                    </div>
                  </div>
                  {locked ? (
                    <span className="font-mono text-[9px] tracking-wide uppercase text-ctrl-text3">
                      Nejde smazat
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="font-mono text-[9px] tracking-[1.5px] uppercase py-1.5 px-2.5 text-ctrl-danger border border-ctrl-danger/40 hover:bg-ctrl-danger/10 disabled:opacity-40"
                      disabled={deleting}
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setPendingDelete(confirming ? null : row.name);
                      }}
                    >
                      Smazat
                    </button>
                  )}
                </div>
                {confirming && (
                  <div className="mt-3 pt-3 border-t border-ctrl-border">
                    <p className="text-[13px] text-ctrl-text2 mb-2.5">
                      Smazat buňku {row.name}? Lidi z ní odeberu. Úkoly a zprávy v ní zůstanou.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="border-0 py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase bg-ctrl-danger text-white disabled:opacity-50"
                        disabled={deleting}
                        onClick={() => removeBucket(row.name)}
                      >
                        {deleting ? "Mažu…" : "Smazat"}
                      </button>
                      <button
                        type="button"
                        className="border border-ctrl-border py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase text-ctrl-text2"
                        disabled={deleting}
                        onClick={() => setPendingDelete(null)}
                      >
                        Zrušit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
