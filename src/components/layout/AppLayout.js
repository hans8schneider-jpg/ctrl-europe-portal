import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../supabase";
import { cn, getInitials } from "../../lib/utils";
import { bucketDotCls, bucketMemberAvCls } from "../../constants/buckets";
import { bucketPath, bucketToSlug } from "../../lib/bucketSlug";
import {
  canSeeAllBuckets,
  getBrowsableBuckets,
  getEffectiveLayer,
  getSidebarBucketSections,
  isDeveloper,
} from "../../lib/permissions";
import { ROLE_LABELS, roleBadgeCls } from "../../constants/roles";
import { getStatusMeta } from "../../constants/status";
import { useAppData } from "../../context/AppDataContext";
import { MobileBottomNav } from "../MobileBottomNav";
import { MyTasksNav } from "../MyTasksNav";
import { NotificationsDropdown } from "../NotificationsDropdown";
import { ReportModal } from "../ReportModal";
import { WorkReportReminderModal } from "../WorkReportReminderModal";
import {
  IconAdmin,
  IconArrowLeft,
  IconCells,
  IconDashboard,
  IconChat,
  IconProfile,
  IconReport,
  IconTasks,
} from "../icons/NavIcons";
import { shouldShowReportReminder } from "../../lib/workReports";

function IconNewsletter({ className = "w-[18px] h-[18px] shrink-0" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 7 9-7" />
    </svg>
  );
}

const NAV_MAIN = [
  { path: "/", label: "Nástěnka", Icon: IconDashboard, end: true },
  { path: "/bunky", label: "Buňky", Icon: IconCells },
  { path: "/chat", label: "Chat", Icon: IconChat },
  { path: "/reporty", label: "Pracovní reporty", Icon: IconTasks },
  { path: "/profil", label: "Profil", Icon: IconProfile },
];

const NAV_ADMIN = [
  { path: "/admin", label: "Admin", Icon: IconAdmin, adminOnly: true },
  {
    path: "/newsletter",
    label: "Newsletter",
    Icon: IconNewsletter,
    newsletter: true,
  },
];

const PAGE_TITLES = {
  "/": "Nástěnka",
  "/bunky": "Buňky",
  "/chat": "Chat",
  "/moje-ukoly": "Moje úkoly",
  "/reporty": "Pracovní reporty",
  "/profil": "Profil",
  "/admin": "Admin",
  "/newsletter": "Newsletter",
};

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    profile,
    openCountByBucket,
    mentionCountByBucket,
    notifications,
    markNotificationsAsRead,
    chatUnreadTotal,
    admin,
    adminPanelAccess,
    touchLastSeen,
    bucketCatalogVersion,
  } = useAppData();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [workReportReminder, setWorkReportReminder] = useState(null);
  const profileMenuRef = useRef(null);
  const isFirstPath = useRef(true);

  useEffect(() => {
    if (!profile?.id) return;
    let cancelled = false;
    (async () => {
      const { data: release, error: releaseError } = await supabase
        .from("feature_releases")
        .select("released")
        .eq("key", "work_reports")
        .maybeSingle();
      const reportsReleased = !releaseError && release?.released === true;
      let reminderError = null;
      if (reportsReleased) {
        const reminderResult = await supabase.rpc("enqueue_work_report_reminders");
        reminderError = reminderResult.error;
      }
      const [{ data: lastReports }, { data: acks }] = await Promise.all([
        supabase
          .from("work_reports")
          .select("created_at")
          .eq("author_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(1),
        supabase
          .from("work_report_reminder_acks")
          .select("cycle_key")
          .eq("profile_id", profile.id),
      ]);
      if (cancelled) return;
      const lastReportAt = lastReports?.[0]?.created_at || null;
      const ackKeys = new Set((acks || []).map((a) => a.cycle_key));
      const check = shouldShowReportReminder({ lastReportAt });
      if (reportsReleased && check.show && reminderError) {
        const { data: existing } = await supabase
          .from("notifications")
          .select("id")
          .eq("type", "work_report_reminder")
          .eq("user_target", profile.id)
          .eq("ref_id", check.cycleKey)
          .limit(1);
        if (!existing?.length) {
          await supabase.from("notifications").insert([
            {
              user_target: profile.id,
              type: "work_report_reminder",
              title: "Připomínka: pracovní report",
              body: "Je čas poslat pracovní report za aktuální cyklus.",
              ref_id: check.cycleKey,
            },
          ]);
        }
      }
      if (cancelled) return;
      if (check.show && !ackKeys.has(check.cycleKey)) {
        setWorkReportReminder(check.cycleKey);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile?.id]);

  const dismissWorkReportReminder = async () => {
    const cycleKey = workReportReminder;
    setWorkReportReminder(null);
    if (!cycleKey || !profile?.id) return;
    await supabase.from("work_report_reminder_acks").upsert({
      profile_id: profile.id,
      cycle_key: cycleKey,
      shown_at: new Date().toISOString(),
    });
  };

  useEffect(() => {
    if (!profile) return;
    if (isFirstPath.current) {
      isFirstPath.current = false;
      return;
    }
    touchLastSeen();
  }, [location.pathname, profile, touchLastSeen]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px)");
    const apply = () => {
      const lock = media.matches;
      document.documentElement.style.overflow = lock ? "hidden" : "";
      document.body.style.overflow = lock ? "hidden" : "";
      document.documentElement.style.overscrollBehavior = lock ? "none" : "";
    };
    apply();
    media.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      document.documentElement.style.overscrollBehavior = "";
    };
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (e) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileMenuOpen]);

  const browsableBuckets = useMemo(
    () => getBrowsableBuckets(profile),
    [profile, bucketCatalogVersion],
  );
  const {
    team: teamBuckets,
    organs: specialBuckets,
    others: otherBuckets,
  } = useMemo(
    () => getSidebarBucketSections(profile),
    [profile, bucketCatalogVersion],
  );

  const bucketMatch = location.pathname.match(/^\/bunka\/([^/]+)/);
  const activeBucketSlug = bucketMatch?.[1] ?? null;
  const activeBucket = activeBucketSlug
    ? (browsableBuckets.find((b) => bucketToSlug(b) === activeBucketSlug) ??
      null)
    : null;

  const renderBucketNavItem = (b) => {
    const bucketOpenCount = openCountByBucket[b] || 0;
    const bucketMentionCount = mentionCountByBucket[b] || 0;
    const hasBoth = bucketOpenCount > 0 && bucketMentionCount > 0;
    return (
      <div
        key={b}
        className={bucketLinkCls(bucketToSlug(b))}
        onClick={() => navigate(bucketPath(b))}
        role="link"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && navigate(bucketPath(b))}
      >
        <div className={cn("w-1.5 h-1.5 shrink-0", bucketDotCls(b))} />
        <span className="text-[11px]">{b}</span>
        {bucketMentionCount > 0 && (
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 bg-ctrl-accent text-white text-[9px] min-w-4 h-4 flex items-center justify-center rounded-lg font-mono animate-badge-pop">
            @
          </span>
        )}
        {bucketOpenCount > 0 && (
          <span
            className={cn(
              "absolute top-1/2 -translate-y-1/2 bg-ctrl-danger text-white text-[9px] min-w-4 h-4 flex items-center justify-center rounded-lg font-mono animate-badge-pop",
              hasBoth ? "right-10" : "right-3.5",
            )}
          >
            {bucketOpenCount > 9 ? "9+" : bucketOpenCount}
          </span>
        )}
      </div>
    );
  };

  const headerTitle =
    activeBucket ||
    PAGE_TITLES[location.pathname] ||
    (location.pathname.startsWith("/chat") ? "Chat" : "");

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const myStatus = getStatusMeta(profile.status || "active");

  const adminNav = NAV_ADMIN.filter((n) => {
    if (n.newsletter) return admin;
    if (n.adminOnly) return adminPanelAccess;
    return true;
  });

  const navLinkCls = ({ isActive }) =>
    cn(
      "flex items-center gap-2.5 py-2.5 px-5 cursor-pointer text-ctrl-text2 text-xs font-semibold tracking-wide uppercase border-l-2 border-transparent transition-all duration-200 relative hover:text-ctrl-text hover:bg-[rgba(42,107,255,0.05)] hover:translate-x-0.5",
      isActive &&
        "text-ctrl-accent border-l-ctrl-accent bg-[rgba(42,107,255,0.1)]",
    );

  const bucketLinkCls = (slug) =>
    cn(
      "flex items-center gap-2.5 py-2.5 px-5 cursor-pointer text-ctrl-text2 text-xs font-semibold tracking-wide uppercase border-l-2 border-transparent transition-all duration-200 relative hover:text-ctrl-text hover:bg-[rgba(42,107,255,0.05)] hover:translate-x-0.5",
      activeBucketSlug === slug &&
        "text-ctrl-accent border-l-ctrl-accent bg-[rgba(42,107,255,0.1)]",
    );

  return (
    <div className="flex min-h-screen max-[900px]:h-dvh max-[900px]:max-h-dvh max-[900px]:min-h-0 max-[900px]:flex-col max-[900px]:overflow-hidden max-[900px]:overscroll-none">
      <aside className="w-[230px] min-h-screen bg-ctrl-panel border-r border-ctrl-border flex flex-col fixed left-0 top-0 bottom-0 z-[200] max-[900px]:hidden">
        <div className="py-6 px-5 pb-4 border-b border-ctrl-border relative overflow-hidden">
          <div className="relative inline-block cursor-default">
            <img
              src="/ctrl_logo_bez_pozadi.png"
              alt="CTRL"
              className="h-9 w-auto"
            />
          </div>
          <div className="font-mono text-[9px] tracking-[2px] text-ctrl-text2 uppercase mt-0.5">
            Members Portal
          </div>
        </div>

        <nav className="flex-1 py-2.5 overflow-y-auto">
          <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
            Navigace
          </div>
          {NAV_MAIN.map((n) => (
            <NavLink
              key={n.path}
              to={n.path}
              end={n.end}
              className={navLinkCls}
            >
              <n.Icon />
              <span>{n.label}</span>
              {n.path === "/chat" && chatUnreadTotal > 0 && (
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 bg-ctrl-danger text-white text-[9px] min-w-4 h-4 flex items-center justify-center rounded-lg font-mono animate-badge-pop">
                  {chatUnreadTotal > 9 ? "9+" : chatUnreadTotal}
                </span>
              )}
            </NavLink>
          ))}

          {adminNav.length > 0 && (
            <>
              <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
                Správa
              </div>
              {adminNav.map((n) => (
                <NavLink
                  key={n.path}
                  to={n.path}
                  end={n.end}
                  className={navLinkCls}
                >
                  <n.Icon />
                  <span>{n.label}</span>
                </NavLink>
              ))}
            </>
          )}

          <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
            Úkoly
          </div>
          <MyTasksNav variant="sidebar" navLinkCls={navLinkCls} />

          {teamBuckets.length > 0 && (
            <>
              <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
                Týmové buňky
              </div>
              {teamBuckets.map(renderBucketNavItem)}
            </>
          )}

          {specialBuckets.length > 0 && (
            <>
              <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
                Orgány
              </div>
              {specialBuckets.map(renderBucketNavItem)}
            </>
          )}

          {otherBuckets.length > 0 && (
            <>
              <div className="py-2.5 px-5 pb-1 font-mono text-[8px] tracking-[3px] text-ctrl-text3 uppercase">
                Ostatní
              </div>
              {otherBuckets.map(renderBucketNavItem)}
            </>
          )}
        </nav>

        <div
          className="border-t border-ctrl-border relative shrink-0"
          ref={profileMenuRef}
        >
          {profileMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 bg-ctrl-panel border-t border-ctrl-border">
              <button
                type="button"
                className="w-full flex items-center gap-2.5 py-2.5 px-5 bg-transparent border-0 border-b border-ctrl-border text-ctrl-text2 text-xs font-semibold tracking-wide uppercase cursor-pointer font-mono text-left transition-all duration-200 hover:text-ctrl-text hover:bg-[rgba(42,107,255,0.05)]"
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate("/profil");
                }}
              >
                <IconProfile />
                <span>Profil</span>
              </button>
              <button
                type="button"
                className="w-full flex items-center gap-2.5 py-2.5 px-5 bg-transparent border-0 border-b border-ctrl-border text-ctrl-text2 text-xs font-semibold tracking-wide uppercase cursor-pointer font-mono text-left transition-all duration-200 hover:text-ctrl-warning hover:bg-[rgba(255,184,0,0.05)]"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setReportModalOpen(true);
                }}
              >
                <IconReport />
                <span>Nahlásit chybu</span>
              </button>
              <button
                type="button"
                className="w-full bg-transparent border-0 text-ctrl-text2 py-2.5 px-5 text-[10px] tracking-[2px] uppercase cursor-pointer font-mono text-left transition-all duration-200 hover:text-ctrl-danger hover:bg-[rgba(255,51,102,0.05)]"
                onClick={() => {
                  setProfileMenuOpen(false);
                  handleLogout();
                }}
              >
                ODHLÁSIT SE
              </button>
            </div>
          )}
          <button
            type="button"
            className={cn(
              "w-full flex items-center gap-2.5 py-3.5 px-5 bg-transparent border-0 cursor-pointer text-left transition-all duration-200 hover:bg-[rgba(42,107,255,0.05)]",
              profileMenuOpen && "bg-[rgba(42,107,255,0.08)]",
              location.pathname === "/profil" &&
                !profileMenuOpen &&
                "bg-[rgba(42,107,255,0.1)]",
            )}
            onClick={() => setProfileMenuOpen((open) => !open)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
          >
            <div
              className={cn(
                "w-9 h-9 shrink-0 flex items-center justify-center text-[13px] font-bold font-mono",
                bucketMemberAvCls(profile.bucket),
              )}
            >
              {getInitials(profile.name)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-bold truncate">
                {profile.name}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span
                  className={cn(
                    "font-mono text-[9px] py-0.5 px-[7px] tracking-wide uppercase",
                    roleBadgeCls(profile.layer),
                  )}
                >
                  {ROLE_LABELS[profile.layer]}
                </span>
                <div className="flex items-center gap-1.5">
                  <div
                    className={cn(
                      "w-[7px] h-[7px] rounded-full shrink-0",
                      (profile.status || "active") === "active" &&
                        "bg-ctrl-success shadow-[0_0_6px_#00e5a0]",
                      profile.status === "away" && "bg-ctrl-warning",
                      profile.status === "needs_help" &&
                        "bg-ctrl-danger animate-pulse",
                    )}
                  />
                  <span className="font-mono text-[9px] text-ctrl-text2 tracking-wide">
                    {myStatus.label}
                  </span>
                </div>
              </div>
            </div>
          </button>
        </div>
      </aside>

      <div className="ml-[230px] flex-1 min-h-screen animate-fade-in max-[900px]:ml-0 max-[900px]:min-h-0 max-[900px]:flex max-[900px]:flex-col max-[900px]:overflow-hidden">
        <header className="h-[54px] bg-ctrl-panel border-b border-ctrl-border flex items-center px-7 gap-0 sticky top-0 z-[100] shrink-0 backdrop-blur-md max-[900px]:px-4 max-[900px]:h-[50px]">
          {activeBucket && (
            <>
              <button
                type="button"
                className="flex items-center gap-1.5 shrink-0 py-1.5 pl-2 pr-2.5 mr-3 rounded-md border border-ctrl-border bg-[rgba(42,107,255,0.06)] text-ctrl-text2 cursor-pointer transition-all duration-200 hover:text-ctrl-accent hover:border-[rgba(42,107,255,0.35)] hover:bg-[rgba(42,107,255,0.12)] max-[480px]:px-2 max-[480px]:mr-2"
                onClick={() => navigate("/bunky")}
                aria-label="Zpět na Buňky"
              >
                <IconArrowLeft />
                <span className="font-mono text-[10px] tracking-[2px] uppercase max-[480px]:sr-only">
                  Buňky
                </span>
              </button>
              <div
                className="w-px h-5 bg-ctrl-border shrink-0 mr-3 max-[480px]:mr-2"
                aria-hidden
              />
            </>
          )}
          <span className="font-mono text-[10px] tracking-[3px] uppercase text-ctrl-text2 truncate min-w-0">
            [CTRL] · {headerTitle}
          </span>
          <div className="ml-auto flex items-center gap-2 shrink-0 pl-3">
            {admin && (
              <span className="text-[9px] py-0.5 px-2 font-mono tracking-wide bg-ctrl-danger text-white">
                ADMIN
              </span>
            )}
            {!admin &&
              adminPanelAccess &&
              (isDeveloper(getEffectiveLayer(profile)) ||
                canSeeAllBuckets(profile)) && (
              <span className="text-[9px] py-0.5 px-2 font-mono tracking-wide bg-ctrl-info text-white">
                DEV
              </span>
            )}
            <NotificationsDropdown
              notifications={notifications}
              onMarkAllRead={markNotificationsAsRead}
            />
          </div>
        </header>

        <main className="p-7 animate-fade-in max-[900px]:flex max-[900px]:flex-col max-[900px]:flex-1 max-[900px]:min-h-0 max-[900px]:overflow-y-auto max-[900px]:overscroll-y-contain max-[900px]:p-4">
          <Outlet />
        </main>
      </div>

      <MobileBottomNav activeBucketSlug={activeBucketSlug} />

      {reportModalOpen && (
        <ReportModal
          profile={profile}
          onClose={() => setReportModalOpen(false)}
        />
      )}

      {workReportReminder && (
        <WorkReportReminderModal
          cycleKey={workReportReminder}
          onDismiss={dismissWorkReportReminder}
        />
      )}
    </div>
  );
}
