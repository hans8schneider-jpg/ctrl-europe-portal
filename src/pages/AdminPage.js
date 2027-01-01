import { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { cn, getInitials, getLastSeenKind } from "../lib/utils";
import { formatDate, formatTime } from "../lib/format";
import {
  ALL_BUCKETS,
  bucketBarCls,
  bucketMemberAvCls,
} from "../constants/buckets";
import { ROLE_LABELS, roleBadgeCls } from "../constants/roles";
import { lastSeenCls } from "../constants/styles";
import { Sec } from "../components/ui/Sec";
import { AdminAuditPanel } from "../components/AdminAuditPanel";
import { AdminBucketsPanel } from "../components/AdminBucketsPanel";
import { AdminDocumentsPanel } from "../components/AdminDocumentsPanel";
import { AdminMembersPanel } from "../components/AdminMembersPanel";
import { MemberModal } from "../components/MemberModal";
import {
  canSeeAllBuckets,
  getEffectiveLayer,
  isAdmin,
  isDeveloper,
} from "../lib/permissions";
import {
  computeMemberWorkStats,
  computePresenceSummary,
  computeTaskSummary,
  getWarningMembers,
  sortByLoginAsc,
  sortByProductivityDesc,
} from "../lib/adminStats";
import { useAppData } from "../context/AppDataContext";

const REPORT_TYPE_LABELS = { bug: "Chyba", idea: "Nápad" };
const REPORT_TYPE_CLS = {
  bug: "bg-ctrl-danger/20 text-ctrl-danger border-ctrl-danger/40",
  idea: "bg-ctrl-warning/15 text-ctrl-warning border-ctrl-warning/40",
};

const statsPanelCls =
  "bg-ctrl-panel border border-ctrl-border p-5 mb-3 max-[900px]:p-3.5 max-[900px]:mb-2.5 rounded-xl";

const statCardCls =
  "p-4 bg-ctrl-panel border border-ctrl-border max-[900px]:p-3 rounded-xl";

const statValueLgCls =
  "text-3xl font-bold leading-none mb-1 max-[900px]:text-[26px] tabular-nums";

const statValueMdCls =
  "text-2xl font-bold leading-none mb-1 max-[900px]:text-[22px] tabular-nums";

const statLabelCls =
  "text-[11px] text-ctrl-text2 max-[900px]:text-[10px] max-[900px]:leading-snug";

function StatMetric({ value, label, valueCls, borderCls }) {
  return (
    <div className={cn(statCardCls, "border-b-2", borderCls)}>
      <div className={cn(statValueLgCls, valueCls)}>{value}</div>
      <div className={statLabelCls}>{label}</div>
    </div>
  );
}

function StatMetricSm({ value, label, valueCls }) {
  return (
    <div className={statCardCls}>
      <div className={cn(statValueMdCls, valueCls)}>{value}</div>
      <div className={statLabelCls}>{label}</div>
    </div>
  );
}

function MobileStatPills({ items }) {
  return (
    <div className="grid grid-cols-3 gap-2 mt-2.5 pt-2.5 border-t border-ctrl-border">
      {items.map((item) => (
        <div key={item.label} className="text-center min-w-0">
          <div
            className={cn(
              "text-sm font-bold leading-none",
              item.valueCls,
            )}
          >
            {item.value}
          </div>
          <div className="text-[10px] text-ctrl-text3 mt-1 leading-tight">
            {item.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function MemberStatsCard({ member: m, onSelect, pills, footer }) {
  return (
    <div
      role="button"
      tabIndex={0}
      className="p-3.5 bg-ctrl-bg2/30 border border-ctrl-border cursor-pointer transition-colors duration-200 hover:border-ctrl-border2 active:bg-ctrl-bg2/50 rounded-lg"
      onClick={() => onSelect(m)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(m);
        }
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={cn(
            "rounded-full w-[32px] h-[32px] flex items-center justify-center text-[11px] font-bold shrink-0",
            bucketMemberAvCls(m.bucket),
          )}
        >
          {getInitials(m.name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-bold leading-snug truncate">
            {m.name}
          </div>
          <div className="text-[11px] text-ctrl-text2 mt-0.5 truncate">
            {(m.memberships ?? []).length > 0
              ? (m.memberships ?? []).map((mm) => mm.bucket).join(" + ")
              : m.bucket}
          </div>
          <div className="text-[11px] text-ctrl-text3 mt-0.5">
            {ROLE_LABELS[m.layer] || m.layer}
          </div>
        </div>
        <div
          className={cn(
            "text-[11px] shrink-0 text-right max-w-[45%] leading-snug",
            lastSeenCls(getLastSeenKind(m.last_seen)),
          )}
        >
          {formatTime(m.last_seen)}
        </div>
      </div>
      {pills}
      {footer}
    </div>
  );
}

export function AdminPage() {
  const { members, profile, tasks, bucketCatalogVersion } = useAppData();
  const fullAdmin = isAdmin(profile.layer);
  const canSeeAudit = fullAdmin || isDeveloper(profile.layer);
  const showDeveloperBadge =
    !fullAdmin &&
    (isDeveloper(getEffectiveLayer(profile)) || canSeeAllBuckets(profile));
  const [activeTab, setActiveTab] = useState("members");
  const [selectedMember, setSelectedMember] = useState(null);
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  useEffect(() => {
    if (!fullAdmin && activeTab === "buckets") {
      setActiveTab("members");
    }
    if (!canSeeAudit && activeTab === "audit") {
      setActiveTab("members");
    }
  }, [fullAdmin, canSeeAudit, activeTab]);

  useEffect(() => {
    if (activeTab !== "reports") return;
    setReportsLoading(true);
    supabase
      .from("member_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setReports(data || []);
        setReportsLoading(false);
      });

    const channel = supabase
      .channel("admin-reports-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "member_reports" },
        (payload) => {
          const row = payload.new;
          if (!row?.id) return;
          setReports((prev) => {
            if (prev.some((r) => String(r.id) === String(row.id))) return prev;
            return [row, ...prev];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeTab]);

  const bucketNames = useMemo(() => [...ALL_BUCKETS], [bucketCatalogVersion]);

  const bucketStats = bucketNames
    .map((bucket) => {
      const bucketMembers = members.filter((m) =>
        (m.memberships ?? []).some((mm) => mm.bucket === bucket),
      );
      const active = bucketMembers.filter(
        (m) => m.last_seen && new Date() - new Date(m.last_seen) < 86400000 * 7,
      );
      return { bucket, total: bucketMembers.length, active: active.length };
    })
    .filter((s) => s.total > 0);

  const maxActive = Math.max(...bucketStats.map((s) => s.active), 1);

  const presenceSummary = useMemo(
    () => computePresenceSummary(members),
    [members],
  );
  const taskSummary = useMemo(() => computeTaskSummary(tasks), [tasks]);
  const memberWorkStats = useMemo(
    () => computeMemberWorkStats(members, tasks),
    [members, tasks],
  );
  const inactiveByLogin = useMemo(
    () => sortByLoginAsc(memberWorkStats),
    [memberWorkStats],
  );
  const topByProductivity = useMemo(
    () => sortByProductivityDesc(memberWorkStats),
    [memberWorkStats],
  );
  const warningMembers = useMemo(() => getWarningMembers(members), [members]);

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-5 max-[900px]:flex-wrap max-[900px]:gap-2 max-[900px]:mb-4">
        <Sec className="!mb-0">Admin panel</Sec>
        {fullAdmin ? (
          <span className="bg-ctrl-danger text-white text-[11px] py-0.5 px-2 rounded-md">
            ADMIN
          </span>
        ) : (
          showDeveloperBadge && (
            <span className="bg-ctrl-info text-white text-[11px] py-0.5 px-2 rounded-md">
              Developer
            </span>
          )
        )}
      </div>

      <div className="flex gap-0 mb-5 border-b border-ctrl-border max-[900px]:overflow-x-auto max-[900px]:-mx-4 max-[900px]:px-4 max-[900px]:scrollbar-none">
        <div
          className={cn(
            "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap",
            activeTab === "members" && "text-ctrl-accent border-b-ctrl-accent",
          )}
          onClick={() => setActiveTab("members")}
        >
          ČLENOVÉ ({members.length})
        </div>
        {fullAdmin && (
          <button
            type="button"
            className={cn(
              "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap bg-transparent",
              activeTab === "buckets" &&
                "text-ctrl-accent border-b-ctrl-accent",
            )}
            onClick={() => setActiveTab("buckets")}
          >
            Buňky
          </button>
        )}
        <div
          className={cn(
            "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap",
            activeTab === "documents" && "text-ctrl-accent border-b-ctrl-accent",
          )}
          onClick={() => setActiveTab("documents")}
        >
          Dokumenty
        </div>
        <div
          className={cn(
            "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap",
            activeTab === "stats" && "text-ctrl-accent border-b-ctrl-accent",
          )}
          onClick={() => setActiveTab("stats")}
        >
          Statistiky
        </div>
        <div
          className={cn(
            "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap",
            activeTab === "reports" && "text-ctrl-accent border-b-ctrl-accent",
          )}
          onClick={() => setActiveTab("reports")}
        >
          Chyby
        </div>
        {canSeeAudit && (
          <div
            className={cn(
              "py-2.5 px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[11px] whitespace-nowrap",
              activeTab === "audit" && "text-ctrl-accent border-b-ctrl-accent",
            )}
            onClick={() => setActiveTab("audit")}
          >
            Evidence
          </div>
        )}
      </div>

      {activeTab === "members" && <AdminMembersPanel />}

      {activeTab === "documents" && (
        <AdminDocumentsPanel profile={profile} />
      )}

      {activeTab === "stats" && (
        <div>
          <div className="grid grid-cols-4 gap-3 mb-3 max-[900px]:grid-cols-2 max-[900px]:gap-2">
            <StatMetric
              value={presenceSummary.online}
              label="Online teď"
              valueCls="text-ctrl-success"
              borderCls="border-b-ctrl-success"
            />
            <StatMetric
              value={presenceSummary.activeWeek}
              label="Přihlášení 7 dní"
              valueCls="text-ctrl-accent"
              borderCls="border-b-ctrl-accent"
            />
            <StatMetric
              value={presenceSummary.inactive7d}
              label="Neaktivní 7+ dní"
              valueCls="text-ctrl-danger"
              borderCls="border-b-ctrl-danger"
            />
            <StatMetric
              value={presenceSummary.neverLoggedIn}
              label="Nikdy se nepřihlásili"
              valueCls="text-ctrl-warning"
              borderCls="border-b-ctrl-warning"
            />
          </div>

          <div className="grid grid-cols-4 gap-3 mb-3 max-[900px]:grid-cols-2 max-[900px]:gap-2">
            <StatMetricSm
              value={taskSummary.completed7d}
              label="Splněno za 7 dní"
              valueCls="text-ctrl-success"
            />
            <StatMetricSm
              value={taskSummary.completed30d}
              label="Splněno za 30 dní"
              valueCls="text-ctrl-text2"
            />
            <StatMetricSm
              value={taskSummary.created7d}
              label="Nových úkolů 7 dní"
              valueCls="text-ctrl-accent"
            />
            <StatMetricSm
              value={taskSummary.openTotal}
              label="Otevřených úkolů"
              valueCls="text-ctrl-warning"
            />
          </div>

          {warningMembers.length > 0 && (
            <div className={cn(statsPanelCls, "border-ctrl-danger/40")}>
              <Sec className="max-[900px]:!text-[10px] max-[900px]:!tracking-[1.5px]">
                VYŽADUJE POZORNOST — SLABÉ NEBO ŽÁDNÉ PŘIHLÁŠENÍ
              </Sec>
              <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed max-[900px]:text-[11px] max-[900px]:mb-2.5">
                Členové, kteří se 3+ dní nepřihlásili nebo portál nikdy
                neotevřeli.
              </p>
              <div className="space-y-2 max-[900px]:space-y-2">
                {warningMembers.map((m) => (
                  <MemberStatsCard
                    key={m.id}
                    member={m}
                    onSelect={setSelectedMember}
                  />
                ))}
              </div>
            </div>
          )}

          <div className={statsPanelCls}>
            <Sec className="max-[900px]:!text-[10px] max-[900px]:!tracking-[1.5px]">
              PŘIHLÁŠENÍ ČLENŮ — OD NEJMÉNĚ AKTIVNÍCH
            </Sec>

            <div className="max-[900px]:hidden overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-[11px] text-ctrl-text3 text-left border-b border-ctrl-border">
                    <th className="py-2 pr-3 font-normal">Člen</th>
                    <th className="py-2 pr-3 font-normal">Buňka</th>
                    <th className="py-2 pr-3 font-normal">Naposledy</th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Splněno 7d
                    </th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Splněno 30d
                    </th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Otevřené
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {inactiveByLogin.map(
                    ({
                      member: m,
                      completed7d,
                      completed30d,
                      openAssigned,
                    }) => (
                      <tr
                        key={m.id}
                        className="border-b border-ctrl-border last:border-b-0 cursor-pointer hover:bg-ctrl-bg2/40 transition-colors duration-200"
                        onClick={() => setSelectedMember(m)}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="text-[13px] font-bold">{m.name}</div>
                          <div className="text-[11px] text-ctrl-text3 mt-0.5">
                            {ROLE_LABELS[m.layer] || m.layer}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-ctrl-text2">
                          {(m.memberships ?? []).find((mm) => mm.is_primary)
                            ?.bucket ?? m.bucket}
                        </td>
                        <td
                          className={cn(
                            "py-2.5 pr-3 text-[11px]",
                            lastSeenCls(getLastSeenKind(m.last_seen)),
                          )}
                        >
                          {formatTime(m.last_seen)}
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-success">
                          {completed7d}
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-text2">
                          {completed30d}
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-warning">
                          {openAssigned}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            <div className="hidden max-[900px]:flex max-[900px]:flex-col max-[900px]:gap-2">
              {inactiveByLogin.map(
                ({ member: m, completed7d, completed30d, openAssigned }) => (
                  <MemberStatsCard
                    key={m.id}
                    member={m}
                    onSelect={setSelectedMember}
                    pills={
                      <MobileStatPills
                        items={[
                          {
                            label: "Splněno 7d",
                            value: completed7d,
                            valueCls: "text-ctrl-success",
                          },
                          {
                            label: "Splněno 30d",
                            value: completed30d,
                            valueCls: "text-ctrl-text2",
                          },
                          {
                            label: "Otevřené",
                            value: openAssigned,
                            valueCls: "text-ctrl-warning",
                          },
                        ]}
                      />
                    }
                  />
                ),
              )}
            </div>
          </div>

          <div className={statsPanelCls}>
            <Sec className="max-[900px]:!text-[10px] max-[900px]:!tracking-[1.5px]">
              PRODUKTIVITA — NEJVÍCE SPLNĚNÝCH ÚKOLŮ (7 DNÍ)
            </Sec>

            <div className="max-[900px]:hidden overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-[11px] text-ctrl-text3 text-left border-b border-ctrl-border">
                    <th className="py-2 pr-3 font-normal">Člen</th>
                    <th className="py-2 pr-3 font-normal">Buňka</th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Splněno 7d
                    </th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Splněno 30d
                    </th>
                    <th className="py-2 pr-3 font-normal text-right">Celkem</th>
                    <th className="py-2 pr-3 font-normal text-right">
                      Vytvořeno 7d
                    </th>
                    <th className="py-2 pr-3 font-normal">Naposledy</th>
                  </tr>
                </thead>
                <tbody>
                  {topByProductivity
                    .filter(
                      (row) =>
                        row.completed7d > 0 ||
                        row.completed30d > 0 ||
                        row.created7d > 0,
                    )
                    .slice(0, 15)
                    .map(
                      ({
                        member: m,
                        completed7d,
                        completed30d,
                        completedTotal,
                        created7d,
                      }) => (
                        <tr
                          key={m.id}
                          className="border-b border-ctrl-border last:border-b-0 cursor-pointer hover:bg-ctrl-bg2/40 transition-colors duration-200"
                          onClick={() => setSelectedMember(m)}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="text-[13px] font-bold">
                              {m.name}
                            </div>
                            <div className="text-[11px] text-ctrl-text3 mt-0.5">
                              {ROLE_LABELS[m.layer] || m.layer}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-ctrl-text2">
                            {(m.memberships ?? []).find((mm) => mm.is_primary)
                              ?.bucket ?? m.bucket}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-success font-bold">
                            {completed7d}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-text2">
                            {completed30d}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-text3">
                            {completedTotal}
                          </td>
                          <td className="py-2.5 pr-3 text-[11px] text-right text-ctrl-accent">
                            {created7d}
                          </td>
                          <td
                            className={cn(
                              "py-2.5 pr-3 text-[11px]",
                              lastSeenCls(getLastSeenKind(m.last_seen)),
                            )}
                          >
                            {formatTime(m.last_seen)}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>

            <div className="hidden max-[900px]:flex max-[900px]:flex-col max-[900px]:gap-2">
              {topByProductivity
                .filter(
                  (row) =>
                    row.completed7d > 0 ||
                    row.completed30d > 0 ||
                    row.created7d > 0,
                )
                .slice(0, 15)
                .map(
                  ({
                    member: m,
                    completed7d,
                    completed30d,
                    completedTotal,
                    created7d,
                  }) => (
                    <MemberStatsCard
                      key={m.id}
                      member={m}
                      onSelect={setSelectedMember}
                      pills={
                        <MobileStatPills
                          items={[
                            {
                              label: "Splněno 7d",
                              value: completed7d,
                              valueCls: "text-ctrl-success",
                            },
                            {
                              label: "Splněno 30d",
                              value: completed30d,
                              valueCls: "text-ctrl-text2",
                            },
                            {
                              label: "Celkem",
                              value: completedTotal,
                              valueCls: "text-ctrl-text3",
                            },
                          ]}
                        />
                      }
                      footer={
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-ctrl-border/60">
                          <span className="text-[11px] text-ctrl-text3">
                            Vytvořeno 7d
                          </span>
                          <span className="text-sm font-bold text-ctrl-accent">
                            {created7d}
                          </span>
                        </div>
                      }
                    />
                  ),
                )}
            </div>

            {topByProductivity.every(
              (row) =>
                row.completed7d === 0 &&
                row.completed30d === 0 &&
                row.created7d === 0,
            ) && (
              <p className="text-xs text-ctrl-text2 py-3 max-[900px]:py-2 max-[900px]:text-[11px]">
                Za posledních 30 dní nikdo nesplnil ani nevytvořil úkol.
              </p>
            )}
          </div>

          <div className={statsPanelCls}>
            <Sec className="max-[900px]:!text-[10px] max-[900px]:!tracking-[1.5px]">
              AKTIVITA BUNĚK — POSLEDNÍCH 7 DNÍ
            </Sec>
            {bucketStats.map((s) => (
              <div
                key={s.bucket}
                className="flex items-center gap-3 py-2.5 border-b border-ctrl-border last:border-b-0 max-[900px]:flex-col max-[900px]:items-stretch max-[900px]:gap-2 max-[900px]:py-3"
              >
                <div className="hidden max-[900px]:flex items-center justify-between gap-2 w-full">
                  <div className="text-[13px] font-bold text-ctrl-text">
                    {s.bucket}
                  </div>
                  <div className="text-[11px] text-ctrl-text2 shrink-0">
                    {s.active}/{s.total} aktivních
                  </div>
                </div>
                <div className="w-[140px] text-xs text-ctrl-text2 shrink-0 max-[900px]:hidden">
                  {s.bucket}
                </div>
                <div className="flex-1 h-1.5 bg-ctrl-border flex gap-px overflow-hidden max-[900px]:w-full max-[900px]:h-2">
                  {Array.from({ length: maxActive }, (_, i) => (
                    <div
                      key={i}
                      className={cn(
                        "flex-1 h-full min-w-0 transition-colors duration-[600ms]",
                        i < s.active
                          ? bucketBarCls(s.bucket)
                          : "bg-transparent",
                      )}
                    />
                  ))}
                </div>
                <div className="text-[11px] text-ctrl-text2 min-w-[80px] text-right max-[900px]:hidden">
                  {s.active}/{s.total} aktivních
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "reports" && (
        <div>
          {reportsLoading && (
            <p className="text-[11px] text-ctrl-text2">
              Načítám hlášení...
            </p>
          )}
          {!reportsLoading && reports.length === 0 && (
            <p className="text-[13px] text-ctrl-text2">
              Zatím žádná hlášení od členů.
            </p>
          )}
          {!reportsLoading &&
            reports.map((r) => {
              const author = members.find((m) => m.id === r.author_id);
              return (
                <div
                  key={r.id}
                  className="py-4 px-4 bg-ctrl-panel border border-ctrl-border mb-2 transition-all duration-200 hover:border-ctrl-border2 max-[900px]:py-3.5 max-[900px]:px-3.5 rounded-xl"
                >
                  <div className="flex items-start gap-3 flex-wrap mb-2 max-[900px]:gap-2">
                    <span
                      className={cn(
                        "text-[11px] py-0.5 px-2 border shrink-0 rounded-lg",
                        REPORT_TYPE_CLS[r.type] ||
                          "border-ctrl-border text-ctrl-text2",
                      )}
                    >
                      {REPORT_TYPE_LABELS[r.type] || r.type}
                    </span>
                    {r.title && (
                      <span className="text-[13px] font-bold flex-1 min-w-0 max-[900px]:w-full max-[900px]:text-sm">
                        {r.title}
                      </span>
                    )}
                    <span className="text-[11px] text-ctrl-text2 ml-auto shrink-0 max-[900px]:ml-0 max-[900px]:w-full">
                      {formatDate(r.created_at)}
                    </span>
                  </div>
                  <p className="text-[13px] text-ctrl-text2 leading-relaxed whitespace-pre-wrap mb-2 max-[900px]:text-xs max-[900px]:mb-2.5">
                    {r.message}
                  </p>
                  <div className="text-[11px] text-ctrl-text3 max-[900px]:text-[11px]">
                    {author ? author.name : "Neznámý člen"}
                    {author?.bucket && ` · ${author.bucket}`}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {fullAdmin && activeTab === "buckets" && <AdminBucketsPanel />}

      {canSeeAudit && activeTab === "audit" && <AdminAuditPanel />}

      {selectedMember && (
        <MemberModal
          member={selectedMember}
          tasks={tasks}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </div>
  );
}
