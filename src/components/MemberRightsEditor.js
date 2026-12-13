import { useMemo, useState } from "react";
import { ALL_BUCKETS, SPECIAL_BUCKETS } from "../constants/buckets";
import { ROLE_LABELS } from "../constants/roles";
import { saveMemberRights } from "../lib/memberRights";
import { cn } from "../lib/utils";
import { useAppData } from "../context/AppDataContext";
import { Sec } from "./ui/Sec";

const GLOBAL_OPTIONS = [
  { value: "", label: "Běžný člen", help: "Práva jdou z buněk. Vedoucí zadává úkoly, člen je plní." },
  { value: "admin", label: "Admin", help: "Celý portál: členové, práva, buňky i newsletter." },
  { value: "developer", label: "Developer", help: "Admin panel a všechny buňky. Newsletter ne." },
  { value: "pozorovatel", label: "Pozorovatel", help: "Vidí týmové buňky a nic v nich nemění." },
];

const fieldCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 px-2.5 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)] disabled:opacity-60";

const selectCls = cn(fieldCls, "cursor-pointer text-xs");

function layerChoices(bucket, specialBuckets) {
  const organ = specialBuckets.includes(bucket);
  const values = organ
    ? ["clen", "vedouci", "predsednictvo", "zastupce_predsednictva"]
    : ["clen", "vedouci"];
  return values.map((value) => ({ value, label: ROLE_LABELS[value] }));
}

function draftFrom(member) {
  const globalLayer = ["admin", "developer", "pozorovatel"].includes(member?.global_layer)
    ? member.global_layer
    : "";
  return {
    globalLayer,
    seeAll: Boolean(member?.can_see_all_buckets),
    memberships: (member?.memberships || []).map((row) => ({
      bucket: row.bucket,
      layer: row.layer || "clen",
    })),
  };
}

function membershipsDiffer(left, right) {
  if (left.length !== right.length) return true;
  return left.some(
    (row, index) => row.bucket !== right[index].bucket || row.layer !== right[index].layer,
  );
}

export function MemberRightsEditor({ member }) {
  const { members, profile, patchMember, bucketCatalogVersion } = useAppData();
  const bucketNames = useMemo(() => [...ALL_BUCKETS], [bucketCatalogVersion]);
  const specialBuckets = useMemo(() => [...SPECIAL_BUCKETS], [bucketCatalogVersion]);
  const [draft, setDraft] = useState(() => draftFrom(member));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const isSelf = String(member?.id) === String(profile?.id);
  const isAdminDraft = draft.globalLayer === "admin";
  const help = GLOBAL_OPTIONS.find((option) => option.value === draft.globalLayer)?.help;
  const baseline = draftFrom(member);
  const dirty =
    draft.globalLayer !== baseline.globalLayer ||
    draft.seeAll !== baseline.seeAll ||
    (!isAdminDraft && membershipsDiffer(draft.memberships, baseline.memberships)) ||
    (isAdminDraft && baseline.memberships.length > 0);

  const updateMembership = (index, patch) => {
    setDraft((prev) => {
      const memberships = prev.memberships.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = { ...row, ...patch };
        if (patch.bucket !== undefined) {
          const allowed = layerChoices(next.bucket, specialBuckets).map((item) => item.value);
          if (!allowed.includes(next.layer)) next.layer = "clen";
        }
        return next;
      });
      return { ...prev, memberships };
    });
    setError(null);
    setNotice(null);
  };

  const save = async () => {
    if (isSelf || !dirty) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const result = await saveMemberRights({
      actorId: profile.id,
      members,
      member,
      globalLayer: draft.globalLayer,
      seeAllBuckets: draft.seeAll,
      memberships: isAdminDraft ? [] : draft.memberships,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    patchMember(member.id, result.patch);
    setDraft(draftFrom({ ...member, ...result.patch, global_layer: result.patch.global_layer }));
    setNotice("Práva jsou uložená.");
  };

  return (
    <div>
      <Sec>Práva</Sec>
      {isSelf && (
        <p className="text-[13px] text-ctrl-text2 mb-3">Svoje práva tady neměníš. Vidíš jen, jak jsou nastavená.</p>
      )}
      <div className="space-y-4">
        <label className="block">
          <span className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5 block">
            Globální vrstva
          </span>
          <select
            className={selectCls}
            value={draft.globalLayer}
            disabled={saving || isSelf}
            onChange={(e) => {
              setDraft((prev) => ({ ...prev, globalLayer: e.target.value }));
              setError(null);
              setNotice(null);
            }}
          >
            {GLOBAL_OPTIONS.map((option) => (
              <option key={option.value || "member"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {help && <p className="mt-1.5 text-[12px] text-ctrl-text3 leading-relaxed">{help}</p>}
        </label>

        <label className={cn("flex items-start gap-2.5", isSelf ? "cursor-default" : "cursor-pointer")}>
          <input
            type="checkbox"
            className="mt-0.5 accent-[#2A6BFF]"
            checked={draft.seeAll}
            disabled={saving || isSelf}
            onChange={(e) => {
              setDraft((prev) => ({ ...prev, seeAll: e.target.checked }));
              setError(null);
              setNotice(null);
            }}
          />
          <span>
            <span className="block text-[13px]">Vidí všechny buňky</span>
            <span className="block text-[12px] text-ctrl-text3 mt-0.5">
              I ty, ve kterých není. Admin a developer je vidí tak jako tak.
            </span>
          </span>
        </label>

        {isAdminDraft ? (
          <p className="text-[13px] text-ctrl-text2">
            Admin nemá členství v buňkách. Vidí a řídí celý portál.
          </p>
        ) : (
          <div className="space-y-2">
            <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
              Buňky a postavení
            </div>
            {draft.memberships.map((row, index) => {
              const used = draft.memberships.map((item) => item.bucket);
              return (
                <div key={`${row.bucket}-${index}`} className="border border-ctrl-border bg-ctrl-bg2/30 p-2.5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-[9px] tracking-[1.5px] uppercase text-ctrl-text3">
                      {index === 0 ? "Hlavní buňka" : "Další buňka"}
                    </span>
                    {!isSelf && (
                      <div className="flex items-center gap-1">
                        {index > 0 && (
                          <button
                            type="button"
                            className="font-mono text-[9px] tracking-wide uppercase text-ctrl-text2 border border-ctrl-border px-1.5 py-1 hover:border-ctrl-accent hover:text-ctrl-accent"
                            disabled={saving}
                            onClick={() => {
                              setDraft((prev) => {
                                const memberships = [...prev.memberships];
                                const [picked] = memberships.splice(index, 1);
                                memberships.unshift(picked);
                                return { ...prev, memberships };
                              });
                              setNotice(null);
                            }}
                          >
                            Nastavit hlavní
                          </button>
                        )}
                        <button
                          type="button"
                          className="font-mono text-[9px] tracking-wide uppercase text-ctrl-text3 border border-ctrl-border px-1.5 py-1 hover:border-ctrl-danger hover:text-ctrl-danger"
                          disabled={saving}
                          onClick={() => {
                            setDraft((prev) => ({
                              ...prev,
                              memberships: prev.memberships.filter((_, rowIndex) => rowIndex !== index),
                            }));
                            setError(null);
                            setNotice(null);
                          }}
                        >
                          Odebrat
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid gap-2 min-[700px]:grid-cols-2">
                    <label className="block min-w-0">
                      <span className="font-mono text-[9px] tracking-[1px] uppercase text-ctrl-text3 mb-1 block">Buňka</span>
                      <select
                        className={selectCls}
                        value={row.bucket}
                        disabled={saving || isSelf}
                        onChange={(e) => updateMembership(index, { bucket: e.target.value })}
                      >
                        <option value="">— vyber —</option>
                        {bucketNames
                          .filter((name) => name === row.bucket || !used.includes(name))
                          .map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block min-w-0">
                      <span className="font-mono text-[9px] tracking-[1px] uppercase text-ctrl-text3 mb-1 block">Postavení</span>
                      <select
                        className={selectCls}
                        value={row.layer}
                        disabled={saving || isSelf || !row.bucket}
                        onChange={(e) => updateMembership(index, { layer: e.target.value })}
                      >
                        {layerChoices(row.bucket, specialBuckets).map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              );
            })}
            {!isSelf && (
              <button
                type="button"
                className="font-mono text-[9px] tracking-[1.5px] uppercase py-2 px-2.5 text-ctrl-text2 border border-dashed border-ctrl-border hover:border-ctrl-accent hover:text-ctrl-accent disabled:opacity-40"
                disabled={saving || draft.memberships.length >= bucketNames.length}
                onClick={() => {
                  setDraft((prev) => ({
                    ...prev,
                    memberships: [...prev.memberships, { bucket: "", layer: "clen" }],
                  }));
                  setNotice(null);
                }}
              >
                + Přidat buňku
              </button>
            )}
            <p className="text-[12px] text-ctrl-text3">
              Hlavní buňka je ta první. Vedoucí v ní smí zadávat úkoly.
            </p>
          </div>
        )}

        {error && <p className="text-[12px] font-mono text-ctrl-danger">{error}</p>}
        {notice && <p className="text-[12px] font-mono text-ctrl-success">{notice}</p>}

        {!isSelf && (
          <button
            type="button"
            className="border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={saving || !dirty}
            onClick={save}
          >
            {saving ? "Ukládám…" : "Uložit práva"}
          </button>
        )}
      </div>
    </div>
  );
}
