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
import { ROLE_LABELS } from "../../constants/roles";
import { getStatusMeta } from "../../constants/status";
import { useAppData } from "../../context/AppDataContext";
import { MobileBottomNav } from "../MobileBottomNav";
import { MyTasksNav } from "../MyTasksNav";
import { NotificationsDropdown } from "../NotificationsDropdown";
import { ReportModal } from "../ReportModal";
import { WorkReportReminderModal } from "../WorkReportReminderModal";
import { docsOrigin } from "../../docs/hosts";
import {
  IconAdmin,
  IconArrowLeft,
  IconCells,
  IconDashboard,
  IconChat,
  IconLogout,
  IconMoon,
  IconSun,
  IconProfile,
  IconReport,
  IconDocument,
  IconSidebar,
} from "../icons/NavIcons";
import { StatusBadge } from "../StatusBadge";
import { useTheme } from "../../lib/theme";
import { shouldShowReportReminder } from "../../lib/workReports";

function IconDocs({ className = "w-[18px] h-[18px] shrink-0" }) {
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
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h5" />
    </svg>
  );
}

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

const NAV_BADGE_CLS =
  "min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[11px] font-semibold tabular-nums shrink-0";

const NAV_MAIN = [
  { path: "/", label: "Nástěnka", Icon: IconDashboard, end: true },
  { path: "/bunky", label: "Buňky", Icon: IconCells },
  { path: "/chat", label: "Chat", Icon: IconChat },
  { path: "/reporty", label: "Pracovní reporty", Icon: IconDocument },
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
  const [sidebarHidden, setSidebarHidden] = useState(() => {
    try {
      return localStorage.getItem("ctrl-sidebar-hidden") === "1";
    } catch {
      return false;
    }
  });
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
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const media = window.matchMedia("(max-width: 900px)");
    const sync = () => {
      if (!media.matches) {
        root.style.removeProperty("--app-h");
        return;
      }
      // iOS při otevření klávesnice posouvá celou stránku místo zmenšení layoutu.
      root.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
      if (window.scrollY !== 0 || vv.offsetTop !== 0) window.scrollTo(0, 0);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    media.addEventListener("change", sync);
    window.addEventListener("focusin", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      media.removeEventListener("change", sync);
      window.removeEventListener("focusin", sync);
      root.style.removeProperty("--app-h");
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("ctrl-sidebar-hidden", sidebarHidden ? "1" : "0");
    } catch {
      /* úložiště nemusí být dostupné */
    }
  }, [sidebarHidden]);

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (e.key.toLowerCase() !== "b") return;
      if (window.matchMedia("(max-width: 900px)").matches) return;
      e.preventDefault();
      setSidebarHidden((hidden) => !hidden);
      setProfileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
    const slug = bucketToSlug(b);
    return (
      <NavLink key={b} to={bucketPath(b)} className={() => navItemCls(activeBucketSlug === slug)}>
        <span className="w-4 flex justify-center shrink-0">
          <span className={cn("w-2 h-2 rounded-full", bucketDotCls(b))} />
        </span>
        <span className="truncate">{b}</span>
        <span className="ml-auto flex items-center gap-1 shrink-0">
          {bucketMentionCount > 0 && (
            <span className={cn(NAV_BADGE_CLS, "bg-ctrl-accent text-white")}>@</span>
          )}
          {bucketOpenCount > 0 && (
            <span className={cn(NAV_BADGE_CLS, "bg-ctrl-panel3 text-ctrl-text2")}>
              {bucketOpenCount > 9 ? "9+" : bucketOpenCount}
            </span>
          )}
        </span>
      </NavLink>
    );
  };

  const fullBleed = location.pathname.startsWith("/chat");
  const mobileChatThread =
    /^\/chat\/.+/.test(location.pathname) ||
    (Boolean(activeBucket) &&
      new URLSearchParams(location.search).get("tab") === "chat");
  const showMobileNav = !mobileChatThread && !activeBucket;

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--mobile-nav-h",
      showMobileNav ? "70px" : "0px",
    );
  }, [showMobileNav]);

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

  const navItemCls = (isActive) =>
    cn(
      "mx-2 flex items-center gap-2.5 h-8 px-2.5 rounded-md cursor-pointer text-[13px] font-medium text-ctrl-text2 transition-colors duration-150 hover:bg-ctrl-overlay/[0.04] hover:text-ctrl-text",
      isActive && "bg-ctrl-overlay/[0.07] text-ctrl-text",
    );
  const navLinkCls = ({ isActive }) => navItemCls(isActive);

  const sectionLabel = (label) => (
    <div className="px-5 pt-5 pb-1.5 text-[11px] font-medium text-ctrl-text3">{label}</div>
  );

  const [theme, setTheme] = useTheme();
  const menuItemCls =
    "w-full flex items-center gap-2.5 h-9 px-3 rounded-md bg-transparent border-0 text-[13px] text-ctrl-text2 cursor-pointer text-left transition-colors duration-150 hover:bg-ctrl-overlay/[0.05] hover:text-ctrl-text";

  return (
    <div className="flex min-h-screen max-[900px]:h-[var(--app-h,100dvh)] max-[900px]:max-h-[var(--app-h,100dvh)] max-[900px]:min-h-0 max-[900px]:flex-col max-[900px]:overflow-hidden max-[900px]:overscroll-none">
      <aside
        id="app-sidebar"
        className={cn(
          "w-[240px] min-h-screen bg-ctrl-bg2 light:bg-ctrl-bg3 border-r border-ctrl-border flex flex-col fixed left-0 top-0 bottom-0 z-[200] transition-transform duration-200 ease-out max-[900px]:hidden",
          sidebarHidden && "-translate-x-full",
        )}
        aria-hidden={sidebarHidden || undefined}
        inert={sidebarHidden ? "" : undefined}
      >
        <div className="h-[56px] pl-5 pr-2 flex items-center gap-2.5 shrink-0">
          <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-6 w-auto" />
          <span className="text-[12px] font-medium text-ctrl-text3 pt-0.5">Portál</span>
          <button
            type="button"
            className="ml-auto w-8 h-8 flex items-center justify-center rounded-md border-0 bg-transparent text-ctrl-text3 cursor-pointer transition-colors duration-150 hover:bg-ctrl-overlay/[0.05] hover:text-ctrl-text"
            onClick={() => {
              setSidebarHidden(true);
              setProfileMenuOpen(false);
            }}
            aria-label="Skrýt postranní panel"
            aria-controls="app-sidebar"
            aria-expanded={!sidebarHidden}
            title="Skrýt postranní panel (Ctrl+B)"
          >
            <IconSidebar />
          </button>
        </div>

        <nav className="flex-1 pb-3 overflow-y-auto">
          <div className="pt-1">
            {NAV_MAIN.map((n) => (
              <NavLink key={n.path} to={n.path} end={n.end} className={navLinkCls}>
                <n.Icon className="w-4 h-4 shrink-0" />
                <span>{n.label}</span>
                {n.path === "/chat" && chatUnreadTotal > 0 && (
                  <span className={cn(NAV_BADGE_CLS, "ml-auto bg-ctrl-accent text-white")}>
                    {chatUnreadTotal > 9 ? "9+" : chatUnreadTotal}
                  </span>
                )}
              </NavLink>
            ))}
            <MyTasksNav variant="sidebar" navLinkCls={navLinkCls} />
            <a href={docsOrigin()} className={navLinkCls({ isActive: false })}>
              <IconDocs className="w-4 h-4 shrink-0" />
              <span>Dokumenty</span>
            </a>
          </div>

          {adminNav.length > 0 && (
            <>
              {sectionLabel("Správa")}
              {adminNav.map((n) => (
                <NavLink key={n.path} to={n.path} end={n.end} className={navLinkCls}>
                  <n.Icon className="w-4 h-4 shrink-0" />
                  <span>{n.label}</span>
                </NavLink>
              ))}
            </>
          )}

          {teamBuckets.length > 0 && (
            <>
              {sectionLabel("Týmové buňky")}
              {teamBuckets.map(renderBucketNavItem)}
            </>
          )}

          {specialBuckets.length > 0 && (
            <>
              {sectionLabel("Orgány")}
              {specialBuckets.map(renderBucketNavItem)}
            </>
          )}

          {otherBuckets.length > 0 && (
            <>
              {sectionLabel("Ostatní")}
              {otherBuckets.map(renderBucketNavItem)}
            </>
          )}
        </nav>

        <div className="relative shrink-0 p-2 border-t border-ctrl-border" ref={profileMenuRef}>
          {profileMenuOpen && (
            <div
              className="absolute bottom-full left-2 right-2 mb-1 p-1 bg-ctrl-panel2 border border-ctrl-border rounded-xl shadow-pop animate-fade-in"
              role="menu"
            >
              <button
                type="button"
                className={menuItemCls}
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate("/profil");
                }}
              >
                <IconProfile className="w-4 h-4 shrink-0" />
                <span>Profil</span>
              </button>
              <button
                type="button"
                className={menuItemCls}
                onClick={() => {
                  setProfileMenuOpen(false);
                  setReportModalOpen(true);
                }}
              >
                <IconReport className="w-4 h-4 shrink-0" />
                <span>Nahlásit chybu</span>
              </button>
              <button
                type="button"
                className={menuItemCls}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? (
                  <IconSun className="w-4 h-4 shrink-0" />
                ) : (
                  <IconMoon className="w-4 h-4 shrink-0" />
                )}
                <span>{theme === "dark" ? "Světlý režim" : "Tmavý režim"}</span>
              </button>
              <div className="h-px bg-ctrl-border my-1 mx-1" />
              <button
                type="button"
                className={cn(menuItemCls, "hover:text-ctrl-danger")}
                onClick={() => {
                  setProfileMenuOpen(false);
                  handleLogout();
                }}
              >
                <IconLogout className="w-4 h-4 shrink-0" />
                <span>Odhlásit se</span>
              </button>
            </div>
          )}
          <button
            type="button"
            className={cn(
              "w-full flex items-center gap-2.5 p-2 rounded-lg bg-transparent border-0 cursor-pointer text-left transition-colors duration-150 hover:bg-ctrl-overlay/[0.04]",
              (profileMenuOpen || location.pathname === "/profil") && "bg-ctrl-overlay/[0.06]",
            )}
            onClick={() => setProfileMenuOpen((open) => !open)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
          >
            <div className="relative shrink-0">
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-semibold",
                  bucketMemberAvCls(profile.bucket),
                )}
              >
                {getInitials(profile.name)}
              </div>
              <StatusBadge
                status={profile.status || "active"}
                className="absolute -bottom-0.5 -right-0.5"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-ctrl-text truncate">{profile.name}</div>
              <div className="text-[12px] text-ctrl-text3 truncate">
                {ROLE_LABELS[profile.layer]} · {myStatus.label}
              </div>
            </div>
          </button>
        </div>
      </aside>

      <div
        className={cn(
          "flex-1 min-w-0 min-h-screen transition-[margin] duration-200 ease-out max-[900px]:ml-0 max-[900px]:min-h-0 max-[900px]:flex max-[900px]:flex-col max-[900px]:overflow-hidden",
          sidebarHidden ? "ml-0" : "ml-[240px]",
        )}
      >
        <header
          className={cn(
            "h-[56px] bg-ctrl-bg/80 border-b border-ctrl-border flex items-center px-8 sticky top-0 z-[100] shrink-0 backdrop-blur-md max-[900px]:px-4 max-[900px]:h-[52px]",
            mobileChatThread && "max-[900px]:hidden",
          )}
        >
          {sidebarHidden && (
            <button
              type="button"
              className="hidden min-[901px]:flex items-center justify-center w-8 h-8 -ml-2 mr-2 shrink-0 rounded-md border-0 bg-transparent text-ctrl-text2 cursor-pointer transition-colors duration-150 hover:bg-ctrl-overlay/[0.05] hover:text-ctrl-text"
              onClick={() => setSidebarHidden(false)}
              aria-label="Zobrazit postranní panel"
              aria-controls="app-sidebar"
              aria-expanded={false}
              title="Zobrazit postranní panel (Ctrl+B)"
            >
              <IconSidebar />
            </button>
          )}
          {activeBucket && (
            <>
              <button
                type="button"
                className="flex items-center gap-1.5 shrink-0 h-8 pl-1.5 pr-2.5 mr-2 rounded-md border-0 bg-transparent text-ctrl-text2 text-[13px] cursor-pointer transition-colors duration-150 hover:bg-ctrl-overlay/[0.05] hover:text-ctrl-text max-[480px]:pr-1.5"
                onClick={() => navigate("/bunky")}
                aria-label="Zpět na Buňky"
              >
                <IconArrowLeft />
                <span className="max-[480px]:sr-only">Buňky</span>
              </button>
              <span className="text-ctrl-text3 mr-2 max-[480px]:hidden" aria-hidden>/</span>
            </>
          )}
          <h1 className="text-[15px] font-semibold text-ctrl-text truncate min-w-0">{headerTitle}</h1>
          <div className="ml-auto flex items-center gap-2 shrink-0 pl-3">
            <a
              href={docsOrigin()}
              className="inline-flex items-center min-[901px]:hidden text-[12px] font-medium text-ctrl-text2 hover:text-ctrl-accent"
            >
              Dokumenty
            </a>
            {admin && (
              <span className="text-[11px] font-medium py-0.5 px-2 rounded-md border border-ctrl-border text-ctrl-text2">
                Admin
              </span>
            )}
            {!admin &&
              adminPanelAccess &&
              (isDeveloper(getEffectiveLayer(profile)) ||
                canSeeAllBuckets(profile)) && (
              <span className="text-[11px] font-medium py-0.5 px-2 rounded-md border border-ctrl-border text-ctrl-text2">
                Dev
              </span>
            )}
            <NotificationsDropdown
              notifications={notifications}
              onMarkAllRead={markNotificationsAsRead}
            />
          </div>
        </header>

        <main
          className={cn(
            "animate-fade-in max-[900px]:flex max-[900px]:flex-col max-[900px]:flex-1 max-[900px]:min-h-0 max-[900px]:overflow-y-auto max-[900px]:overscroll-y-contain",
            mobileChatThread ? "max-[900px]:p-0" : "max-[900px]:p-4",
            activeBucket &&
              !mobileChatThread &&
              "max-[900px]:pb-[max(1rem,env(safe-area-inset-bottom))]",
            !fullBleed && "px-8 py-7",
          )}
        >
          <div
            className={cn(
              "mx-auto w-full max-[900px]:flex max-[900px]:flex-col max-[900px]:flex-1 max-[900px]:min-h-0",
              !fullBleed && "max-w-[1640px]",
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>

      {showMobileNav && <MobileBottomNav activeBucketSlug={activeBucketSlug} />}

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
