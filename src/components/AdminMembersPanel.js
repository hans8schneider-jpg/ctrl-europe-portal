import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ALL_BUCKETS, bucketMemberAvCls } from "../constants/buckets";
import { ROLE_LABELS, roleBadgeCls } from "../constants/roles";
import { lastSeenCls } from "../constants/styles";
import { formatTime } from "../lib/format";
import {
  loadPasswordResetReadiness,
  sendPasswordReset,
} from "../lib/passwordReset";
import { canManagePortalUsers, isAdmin } from "../lib/permissions";
import { cn, getInitials, getLastSeenKind } from "../lib/utils";
import { useAppData } from "../context/AppDataContext";
import { AddMemberForm } from "./AddMemberForm";
import { MemberModal } from "./MemberModal";
import { MemberRightsEditor } from "./MemberRightsEditor";
import { Sec } from "./ui/Sec";

const LAYER_FILTER_ORDER = [
  "admin",
  "developer",
  "predsednictvo",
  "zastupce_predsednictva",
  "vedouci",
  "clen",
  "pozorovatel",
];

const fieldCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 px-2.5 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]";

const selectCls = cn(fieldCls, "cursor-pointer text-ctrl-text2 text-xs");

function bucketLine(member) {
  const memberships = member.memberships ?? [];
  if (memberships.length) return memberships.map((row) => row.bucket).join(" · ");
  if (member.global_layer === "admin") return "Celý portál";
  return member.bucket || "Bez buňky";
}

export function AdminMembersPanel() {
  const { members, profile, tasks, bucketCatalogVersion } = useAppData();
  const fullAdmin = isAdmin(profile.layer);
  const canResetPasswords = canManagePortalUsers(profile);
  const bucketNames = useMemo(() => [...ALL_BUCKETS], [bucketCatalogVersion]);
  const [nameQuery, setNameQuery] = useState("");
  const [bucketFilter, setBucketFilter] = useState("");
  const [layerFilter, setLayerFilter] = useState("");
  const [pickedId, setPickedId] = useState(null);
  const [cardMember, setCardMember] = useState(null);
  const [readyIds, setReadyIds] = useState(null);
  const [readinessError, setReadinessError] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [sending, setSending] = useState(false);
  const [resetNotice, setResetNotice] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!adding) return;
    const onKey = (event) => {
      if (event.key === "Escape") setAdding(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [adding]);

  useEffect(() => {
    if (!canResetPasswords) return;
    let cancelled = false;
    loadPasswordResetReadiness().then(({ readyIds: ids, message }) => {
      if (cancelled) return;
      setReadyIds(ids);
      setReadinessError(message);
    });
    return () => {
      cancelled = true;
    };
  }, [canResetPasswords]);

  const filtersActive = Boolean(nameQuery.trim() || bucketFilter || layerFilter);
  const filtered = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (q && !member.name?.toLowerCase().includes(q)) return false;
      if (bucketFilter && !(member.memberships ?? []).some((row) => row.bucket === bucketFilter)) {
        return false;
      }
      if (layerFilter) {
        const hasLayer =
          member.layer === layerFilter ||
          (member.memberships ?? []).some((row) => row.layer === layerFilter);
        if (!hasLayer) return false;
      }
      return true;
    });
  }, [members, nameQuery, bucketFilter, layerFilter]);

  const picked = members.find((member) => String(member.id) === String(pickedId)) || null;

  useEffect(() => {
    if (!pickedId) return;
    if (members.some((member) => String(member.id) === String(pickedId))) return;
    setPickedId(null);
  }, [members, pickedId]);

  const pick = (member) => {
    setPickedId(member.id);
    setConfirmReset(false);
    setResetNotice(null);
    requestAnimationFrame(() => {
      document.querySelector("main")?.scrollTo({ top: 0 });
    });
  };

  const sendReset = async () => {
    if (!picked) return;
    setSending(true);
    setResetNotice(null);
    const result = await sendPasswordReset(picked.id);
    setSending(false);
    setConfirmReset(false);
    setResetNotice({
      ok: result.sent,
      text: result.sent
        ? `Odkaz na nové heslo odešel uživateli ${picked.name}.`
        : result.message,
    });
  };

  const ready = picked && readyIds?.has(String(picked.id));

  return (
    <div>
      <div className="min-[900px]:grid min-[900px]:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] min-[900px]:gap-3 min-[900px]:items-stretch">
        <section
          className={cn(
            "bg-ctrl-panel border border-ctrl-border min-w-0 flex flex-col min-[900px]:max-h-[calc(100dvh-210px)]",
            picked && "max-[900px]:hidden",
          )}
        >
          <div className="p-3 border-b border-ctrl-border space-y-2">
            <input
              type="search"
              className={fieldCls}
              placeholder="Hledat podle jména..."
              value={nameQuery}
              onChange={(e) => setNameQuery(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                className={selectCls}
                value={bucketFilter}
                aria-label="Buňka"
                onChange={(e) => setBucketFilter(e.target.value)}
              >
                <option value="">Všechny buňky</option>
                {bucketNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                className={selectCls}
                value={layerFilter}
                aria-label="Vrstva"
                onChange={(e) => setLayerFilter(e.target.value)}
              >
                <option value="">Všechny vrstvy</option>
                {LAYER_FILTER_ORDER.map((layer) => (
                  <option key={layer} value={layer}>
                    {ROLE_LABELS[layer]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text3">
                {filtersActive
                  ? `${filtered.length} z ${members.length}`
                  : `${members.length} členů`}
              </span>
              <div className="flex items-center gap-2">
                {filtersActive && (
                  <button
                    type="button"
                    className="font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-text"
                    onClick={() => {
                      setNameQuery("");
                      setBucketFilter("");
                      setLayerFilter("");
                    }}
                  >
                    Zrušit filtry
                  </button>
                )}
                <button
                  type="button"
                  className="border-0 py-1.5 px-2.5 text-[10px] font-bold tracking-[1px] uppercase cursor-pointer font-sans bg-ctrl-accent text-white transition-colors hover:bg-ctrl-accent2"
                  onClick={() => setAdding(true)}
                >
                  Přidat člena
                </button>
              </div>
            </div>
          </div>

          <div className="min-[900px]:overflow-y-auto min-[900px]:flex-1">
            {filtered.length === 0 && (
              <p className="text-[13px] text-ctrl-text2 px-3 py-8 text-center">
                {filtersActive ? "Nikdo neodpovídá filtrům." : "Zatím žádní členové."}
              </p>
            )}
            {filtered.map((member) => {
              const active = String(member.id) === String(pickedId);
              return (
                <button
                  key={member.id}
                  type="button"
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "w-full text-left px-3 py-2.5 flex items-center gap-2.5 border-b border-ctrl-border last:border-b-0 transition-colors",
                    active
                      ? "bg-[rgba(42,107,255,0.08)] shadow-[inset_2px_0_0_#2A6BFF]"
                      : "hover:bg-ctrl-bg2/70",
                  )}
                  onClick={() => pick(member)}
                >
                  <div
                    className={cn(
                      "w-8 h-8 flex items-center justify-center text-[11px] font-bold font-mono shrink-0",
                      bucketMemberAvCls(member.bucket),
                    )}
                  >
                    {getInitials(member.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold truncate">{member.name}</div>
                    <div className="font-mono text-[10px] text-ctrl-text2 truncate mt-0.5">
                      {member.role ? `${member.role} · ` : ""}
                      {bucketLine(member)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={cn(
                        "inline-block font-mono text-[9px] py-0.5 px-1.5 tracking-wide uppercase",
                        roleBadgeCls(member.layer),
                      )}
                    >
                      {ROLE_LABELS[member.layer] || member.layer}
                    </span>
                    <div
                      className={cn(
                        "font-mono text-[10px] mt-1",
                        lastSeenCls(getLastSeenKind(member.last_seen)),
                      )}
                    >
                      {formatTime(member.last_seen)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section
          className={cn(
            "bg-ctrl-panel border border-ctrl-border min-w-0 min-[900px]:max-h-[calc(100dvh-210px)] min-[900px]:overflow-y-auto",
            !picked && "max-[900px]:hidden",
          )}
        >
          {!picked ? (
            <div className="p-6">
              <Sec>Člen</Sec>
              <p className="text-[13px] text-ctrl-text2 max-w-[420px]">
                Vyber člověka v seznamu. Tady nastavíš práva, heslo a otevřeš jeho kartu.
              </p>
            </div>
          ) : (
            <div className="p-4 max-[900px]:p-3.5 max-[900px]:pb-8">
              <button
                type="button"
                className="min-[900px]:hidden mb-3 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-text"
                onClick={() => setPickedId(null)}
              >
                ← Seznam
              </button>

              <div className="flex items-start gap-3 mb-4">
                <div
                  className={cn(
                    "w-12 h-12 flex items-center justify-center text-sm font-bold font-mono shrink-0",
                    bucketMemberAvCls(picked.bucket),
                  )}
                >
                  {getInitials(picked.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold leading-tight">{picked.name}</h2>
                    <span
                      className={cn(
                        "font-mono text-[9px] py-0.5 px-1.5 tracking-wide uppercase",
                        roleBadgeCls(picked.layer),
                      )}
                    >
                      {ROLE_LABELS[picked.layer] || picked.layer}
                    </span>
                  </div>
                  {picked.role && (
                    <p className="text-[13px] text-ctrl-text2 mt-1">{picked.role}</p>
                  )}
                  <p
                    className={cn(
                      "font-mono text-[10px] mt-1",
                      lastSeenCls(getLastSeenKind(picked.last_seen)),
                    )}
                  >
                    {formatTime(picked.last_seen)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {(picked.memberships ?? []).length > 0 ? (
                  (picked.memberships ?? []).map((row) => (
                    <span
                      key={row.bucket}
                      className="font-mono text-[9px] tracking-wide uppercase py-1 px-2 bg-ctrl-bg2 border border-ctrl-border text-ctrl-text2"
                    >
                      {ROLE_LABELS[row.layer] || row.layer} · {row.bucket}
                    </span>
                  ))
                ) : (
                  <span className="font-mono text-[9px] tracking-wide uppercase py-1 px-2 bg-ctrl-bg2 border border-ctrl-border text-ctrl-text3">
                    {picked.global_layer === "admin" ? "Celý portál" : "Bez buňky"}
                  </span>
                )}
                {picked.can_see_all_buckets && (
                  <span className="font-mono text-[9px] tracking-wide uppercase py-1 px-2 bg-[rgba(42,107,255,0.12)] text-ctrl-accent">
                    Všechny buňky
                  </span>
                )}
              </div>

              <button
                type="button"
                className="mb-5 border border-ctrl-border py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text"
                onClick={() => setCardMember(picked)}
              >
                Otevřít kartu
              </button>

              {fullAdmin && (
                <div className="pt-4 border-t border-ctrl-border">
                  <MemberRightsEditor key={picked.id} member={picked} />
                </div>
              )}

              {canResetPasswords && (
                <div className="pt-5 mt-5 border-t border-ctrl-border">
                  <Sec>Heslo</Sec>
                  {readinessError ? (
                    <p className="font-mono text-[11px] text-ctrl-danger">{readinessError}</p>
                  ) : readyIds === null ? (
                    <p className="font-mono text-[10px] text-ctrl-text3">Kontroluji e-mail...</p>
                  ) : ready ? (
                    <div>
                      {!confirmReset ? (
                        <button
                          type="button"
                          className="border border-ctrl-border py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase text-ctrl-text2 hover:border-ctrl-accent hover:text-ctrl-accent disabled:opacity-50"
                          disabled={sending}
                          onClick={() => {
                            setResetNotice(null);
                            setConfirmReset(true);
                          }}
                        >
                          Poslat odkaz na nové heslo
                        </button>
                      ) : (
                        <div>
                          <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-3">
                            {picked.name} dostane e-mail s odkazem, kde si nastaví nové heslo. Heslo v mailu nebude.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="border-0 py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50"
                              disabled={sending}
                              onClick={sendReset}
                            >
                              {sending ? "Odesílám..." : "Odeslat e-mail"}
                            </button>
                            <button
                              type="button"
                              className="border border-ctrl-border py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase text-ctrl-text2"
                              disabled={sending}
                              onClick={() => setConfirmReset(false)}
                            >
                              Zrušit
                            </button>
                          </div>
                        </div>
                      )}
                      {resetNotice && (
                        <p
                          className={cn(
                            "font-mono text-[11px] mt-2.5",
                            resetNotice.ok ? "text-ctrl-success" : "text-ctrl-danger",
                          )}
                        >
                          {resetNotice.ok ? "✓ " : "// "}
                          {resetNotice.text}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[13px] text-ctrl-text3">Bez ověřeného e-mailu, odkaz poslat nejde.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {cardMember && (
        <MemberModal
          member={cardMember}
          tasks={tasks}
          onClose={() => setCardMember(null)}
        />
      )}

      {adding &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden p-4 sm:p-6 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm max-[900px]:bottom-[70px] max-[900px]:p-3"
            onClick={() => setAdding(false)}
          >
            <div
              className="bg-ctrl-panel border border-ctrl-border w-full max-w-[640px] max-h-full overflow-y-auto shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-member-title"
            >
              <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 max-[900px]:px-4">
                <h2 id="add-member-title" className="font-sans text-lg font-bold text-ctrl-text">
                  Nový člen
                </h2>
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="w-8 h-8 flex items-center justify-center bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
                  aria-label="Zavřít"
                >
                  ×
                </button>
              </div>
              <AddMemberForm />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
