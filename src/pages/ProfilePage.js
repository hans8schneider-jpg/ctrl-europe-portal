import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import { cn, getInitials, isUserOnline } from "../lib/utils";
import { formatTime } from "../lib/format";
import {
  bucketAvCls,
  bucketDotCls,
  bucketOrganBadgeCls,
  SPECIAL_BUCKETS,
} from "../constants/buckets";
import { ROLE_LABELS, roleBadgeCls } from "../constants/roles";
import { getEffectiveLayer } from "../lib/permissions";
import { Sec } from "../components/ui/Sec";
import { ThemeSettings } from "../components/ThemeSettings";
import { StatusPicker } from "../components/ui/StatusPicker";
import { StatusBadge } from "../components/StatusBadge";
import { PasswordChange } from "../components/PasswordChange";
import { EmailChange } from "../components/EmailChange";
import { NotificationSettings } from "../components/NotificationSettings";
import { AssociationDocuments } from "../components/AssociationDocuments";
import { ReportModal } from "../components/ReportModal";
import { IconAdmin, IconReport } from "../components/icons/NavIcons";
import { useAppData } from "../context/AppDataContext";

const panelCls =
  "bg-ctrl-panel border border-ctrl-border transition-all duration-[250ms] hover:border-ctrl-border2 rounded-xl";

const profileIdInputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg";

function IconNewsletter({ className = "w-[18px] h-[18px] shrink-0" }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 7 9-7" />
    </svg>
  );
}

function PortalRow({ icon, title, desc, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 py-3.5 text-left cursor-pointer transition-colors hover:bg-ctrl-bg2/25 -mx-2 px-2 border-b border-ctrl-border last:border-b-0"
    >
      <span className="w-10 h-10 flex items-center justify-center bg-ctrl-bg2 border border-ctrl-border shrink-0 text-ctrl-accent rounded-lg">
        {icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-semibold mb-0.5">{title}</div>
        <div className="text-[11px] text-ctrl-text2 leading-snug">
          {desc}
        </div>
      </div>
      <span className="text-[12px] text-ctrl-text3 shrink-0">→</span>
    </button>
  );
}

function BucketChip({ bucket, layer, isPrimary, isOrgan }) {
  if (!bucket) return null;
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 py-1.5 pl-2.5 pr-2 max-w-full border rounded-lg",
        isPrimary
          ? "bg-ctrl-bg2/70 border-ctrl-border2"
          : "bg-ctrl-bg2/40 border-ctrl-border",
      )}
    >
      <span
        className={cn("w-2 h-2 rounded-full shrink-0", bucketDotCls(bucket))}
      />
      <span className="text-[13px] font-medium truncate">{bucket}</span>
      {isPrimary && (
        <span className="text-[10px] text-ctrl-text3 shrink-0">primární</span>
      )}
      <div className="flex items-center gap-1 shrink-0">
        {layer && (
          <span className="text-[10px] py-0.5 px-1.5 text-ctrl-text3 bg-ctrl-bg2 border border-ctrl-border rounded-lg">
            {layer}
          </span>
        )}
        {isOrgan && (
          <span
            className={cn(
              "text-[10px] py-0.5 px-1.5 border border-current/25 rounded-lg",
              bucketOrganBadgeCls(bucket),
            )}
          >
            ORG
          </span>
        )}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const navigate = useNavigate();
  const { profile, setProfile, patchMember, admin, adminPanelAccess, bucketCatalogVersion } = useAppData();
  const organBuckets = useMemo(() => new Set(SPECIAL_BUCKETS), [bucketCatalogVersion]);
  const [status, setStatus] = useState(profile.status || "active");
  const [loggingOut, setLoggingOut] = useState(false);
  const [showProfileId, setShowProfileId] = useState(false);
  const [profileIdCopied, setProfileIdCopied] = useState(false);
  const [profileIdAuthOpen, setProfileIdAuthOpen] = useState(false);
  const [profileIdPassword, setProfileIdPassword] = useState("");
  const [profileIdAuthError, setProfileIdAuthError] = useState("");
  const [profileIdAuthLoading, setProfileIdAuthLoading] = useState(false);
  const [profileIdPasswordVisible, setProfileIdPasswordVisible] =
    useState(false);
  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  useEffect(() => {
    setStatus(profile.status || "active");
  }, [profile.status]);

  const online = isUserOnline(profile.last_seen);
  const [statusSaving, setStatusSaving] = useState(false);

  const effectiveLayer = getEffectiveLayer(profile);

  const updateStatus = async (newStatus) => {
    const prev = status;
    setStatus(newStatus);
    setProfile((p) => (p ? { ...p, status: newStatus } : p));
    patchMember(profile.id, { status: newStatus });
    setStatusSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ status: newStatus })
      .eq("id", profile.id);
    setStatusSaving(false);
    if (error) {
      setStatus(prev);
      setProfile((p) => (p ? { ...p, status: prev } : p));
      patchMember(profile.id, { status: prev });
    }
  };

  const activityLabel = online
    ? "Právě na portálu"
    : formatTime(profile.last_seen) === "Nikdy"
      ? "Ještě neaktivní"
      : `Naposledy ${formatTime(profile.last_seen).toLowerCase()}`;

  const handleLogout = async () => {
    setLoggingOut(true);
    await supabase.auth.signOut();
    navigate("/");
  };

  const copyProfileId = async () => {
    if (!profile.profile_id) return;
    try {
      await navigator.clipboard.writeText(profile.profile_id);
      setProfileIdCopied(true);
      setTimeout(() => setProfileIdCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const closeProfileIdAuth = () => {
    setProfileIdAuthOpen(false);
    setProfileIdPassword("");
    setProfileIdAuthError("");
    setProfileIdPasswordVisible(false);
  };

  const confirmProfileIdAuth = async () => {
    if (!profileIdPassword) {
      setProfileIdAuthError("Zadej heslo");
      return;
    }
    setProfileIdAuthLoading(true);
    setProfileIdAuthError("");
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user?.email) {
      setProfileIdAuthError("Relace vypršela — přihlas se znovu");
      setProfileIdAuthLoading(false);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: profileIdPassword,
    });
    setProfileIdAuthLoading(false);
    if (error) {
      setProfileIdAuthError("Heslo je nesprávné");
      return;
    }
    setProfileIdPassword("");
    setProfileIdAuthOpen(false);
    setShowProfileId(true);
  };

  return (
    <div className="animate-fade-in flex flex-col gap-4">
      <section className={cn(panelCls, "overflow-hidden")}>
        <div className="px-6 py-6 max-[640px]:px-4 max-[640px]:py-5 bg-gradient-to-br from-[rgb(var(--ctrl-accent)/0.12)] via-transparent to-transparent">
          <div className="flex items-center gap-5 max-[640px]:flex-col max-[640px]:text-center max-[640px]:gap-3">
            <div className="relative shrink-0">
              <div
                className={cn(
                  "w-[88px] h-[88px] max-[640px]:w-[76px] max-[640px]:h-[76px] rounded-full flex items-center justify-center text-[30px] max-[640px]:text-[26px] font-bold shadow-[0_8px_32px_rgba(0,0,0,0.25)] tabular-nums",
                  bucketAvCls(profile.bucket),
                )}
              >
                {getInitials(profile.name)}
              </div>
              <StatusBadge
                status={status}
                isOnline={online}
                size="lg"
                className="absolute bottom-1 right-1"
              />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-[24px] max-[640px]:text-[21px] font-extrabold leading-tight break-words">
                {profile.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 mt-2 max-[640px]:justify-center">
                <span
                  className={cn(
                    "inline-block text-[11px] py-1 px-2.5",
                    roleBadgeCls(effectiveLayer),
                  )}
                >
                  {ROLE_LABELS[effectiveLayer] || effectiveLayer}
                </span>
                {profile.role && (
                  <span className="text-[12px] text-ctrl-text2">
                    {profile.role}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[12px] max-[640px]:justify-center">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    online ? "text-ctrl-success" : "text-ctrl-text2",
                  )}
                >
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      online ? "bg-ctrl-success" : "bg-ctrl-text3",
                    )}
                  />
                  {activityLabel}
                </span>
                {profile.username && (
                  <span className="text-ctrl-text3">@{profile.username}</span>
                )}
              </div>
            </div>

            <div className="w-[240px] shrink-0 max-[640px]:w-full max-[640px]:text-left">
              <div className="text-[11px] text-ctrl-text2 mb-1.5">Můj stav</div>
              <StatusPicker
                value={status}
                onChange={updateStatus}
                disabled={statusSaving}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-ctrl-border px-6 py-4 max-[640px]:px-4">
          <div className="text-[11px] text-ctrl-text2 mb-2.5">Moje buňky</div>
          <div className="flex flex-wrap gap-2">
            {(profile.memberships ?? []).length > 0 ? (
              (profile.memberships ?? []).map((m) => (
                <BucketChip
                  key={m.id ?? m.bucket}
                  bucket={m.bucket}
                  layer={m.layer}
                  isPrimary={m.is_primary}
                  isOrgan={organBuckets.has(m.bucket)}
                />
              ))
            ) : profile.bucket ? (
              <BucketChip
                bucket={profile.bucket}
                isPrimary
                isOrgan={organBuckets.has(profile.bucket)}
              />
            ) : (
              <span className="text-[12px] text-ctrl-text3">
                Zatím nejsi v žádné buňce.
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 items-start grid-cols-1 min-[1280px]:grid-cols-2">
        <div className="flex flex-col gap-4 min-w-0">
          <section className={cn(panelCls, "p-5 hidden max-[900px]:block")}>
            <Sec>Portál</Sec>
            <div>
              {adminPanelAccess && (
                <PortalRow
                  icon={<IconAdmin />}
                  title="Admin"
                  desc="Členové, chyby a správa portálu"
                  onClick={() => navigate("/admin")}
                />
              )}
              {admin && (
                <PortalRow
                  icon={<IconNewsletter />}
                  title="Newsletter"
                  desc="Odeslání newsletteru členům"
                  onClick={() => navigate("/newsletter")}
                />
              )}
              <PortalRow
                icon={<IconReport className="w-[18px] h-[18px] shrink-0 text-ctrl-warning" />}
                title="Nahlásit chybu"
                desc="Chyba nebo nápad na portál"
                onClick={() => setReportModalOpen(true)}
              />
            </div>
          </section>

          <section className={cn(panelCls, "overflow-hidden")}>
            <div className="px-5 pt-5 pb-4">
              <Sec className="!mb-1">Účet a zabezpečení</Sec>
              <p className="text-xs text-ctrl-text2 leading-relaxed">
                Přihlašovací údaje a tvoje identifikace v portálu.
              </p>
            </div>
            <div className="border-t border-ctrl-border divide-y divide-ctrl-border">
              {profile.username && (
                <div className="px-5 py-4">
                  <Sec className="!mb-0">Uživatelské jméno</Sec>
                  <p className="text-xs text-ctrl-text2 mt-2">
                    Přihlašuješ se jako{" "}
                    <span className="text-ctrl-accent">{profile.username}</span>
                  </p>
                </div>
              )}

              <EmailChange
                className="px-5 py-4"
                email={profile.contact_email}
                open={emailChangeOpen}
                onOpenChange={setEmailChangeOpen}
                onChanged={(next) =>
                  setProfile((current) => (current ? { ...current, ...next } : current))
                }
              />

              <PasswordChange
                className="px-5 py-4"
                description="Po změně ti o ní přijde potvrzení e-mailem."
              />

              {profile.profile_id && (
                <div className="px-5 py-4">
                  <div className="flex justify-between items-center gap-3">
                    <Sec className="!mb-0">Moje ID</Sec>
                    {!showProfileId && (
                      <button
                        type="button"
                        onClick={() => setProfileIdAuthOpen(true)}
                        className="shrink-0 py-1.5 px-3 text-xs font-semibold cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text rounded-lg"
                      >
                        Zobrazit
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-ctrl-text2 mt-2 leading-relaxed">
                    Unikátní ID v portálu. Použij ho při akcích, kde tě systém
                    potřebuje identifikovat.
                  </p>
                  {showProfileId && (
                    <div className="flex flex-wrap items-center gap-2 mt-3 animate-fade-in">
                      <span className="text-[13px] text-ctrl-accent py-1.5 px-2.5 bg-ctrl-bg2 border border-ctrl-border rounded-lg break-all">
                        {profile.profile_id}
                      </span>
                      <button
                        type="button"
                        onClick={copyProfileId}
                        className="text-[11px] py-1.5 px-2.5 border border-ctrl-border text-ctrl-text2 transition-colors hover:border-ctrl-accent hover:text-ctrl-accent rounded-lg"
                        title="Kopírovat ID"
                      >
                        {profileIdCopied ? "Zkopírováno" : "Kopírovat"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileId(false);
                          setProfileIdCopied(false);
                        }}
                        className="text-[11px] py-1.5 px-2.5 border border-ctrl-border text-ctrl-text2 transition-colors hover:border-ctrl-text2 hover:text-ctrl-text rounded-lg"
                      >
                        Skrýt
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="px-5 py-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Sec className="!mb-0">Odhlášení</Sec>
                  <p className="text-xs text-ctrl-text2 mt-2 leading-relaxed">
                    Ukončíš relaci na tomto zařízení.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="shrink-0 border border-ctrl-border bg-transparent text-ctrl-text2 py-1.5 px-3 text-xs font-semibold cursor-pointer font-sans transition-all duration-200 hover:border-ctrl-danger hover:text-ctrl-danger disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
                >
                  {loggingOut ? "Odhlašuji..." : "Odhlásit se"}
                </button>
              </div>
            </div>
          </section>

          <ThemeSettings className={cn(panelCls, "p-5")} />
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <NotificationSettings profile={profile} />

          <AssociationDocuments
            className={cn(panelCls, "p-5")}
            profile={profile}
          />
        </div>
      </div>

      <section
        className={cn(
          panelCls,
          "p-5 border-l-2 border-l-ctrl-accent bg-gradient-to-r from-[rgb(var(--ctrl-accent)/0.06)] to-transparent",
        )}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-[640px]">
            <Sec>CTRL Europe Team</Sec>
            <p className="text-[13px] text-ctrl-text2 leading-relaxed">
              CEE Youth Platform zaměřená na digitální hrozby naší generace. AI,
              deepfakes, dezinformace — a proč nás školy nepřipravují.
            </p>
          </div>
          <blockquote className="text-[12px] text-ctrl-accent">
            "Take control before someone else does."
          </blockquote>
        </div>
      </section>

      {reportModalOpen && (
        <ReportModal profile={profile} onClose={() => setReportModalOpen(false)} />
      )}

      {profileIdAuthOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm max-[900px]:bottom-[var(--mobile-nav-h,70px)]"
            onClick={closeProfileIdAuth}
          >
            <div
              className="bg-ctrl-panel border border-ctrl-border rounded-lg w-full max-w-[400px] shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative px-6 pt-6 pb-4 border-b border-ctrl-border">
                <button
                  type="button"
                  onClick={closeProfileIdAuth}
                  className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
                  aria-label="Zavřít"
                >
                  ×
                </button>
                <Sec className="!mb-2">Ověření hesla</Sec>
                <p className="text-[13px] text-ctrl-text2 leading-relaxed pr-8">
                  Pro zobrazení tvého ID zadej heslo k účtu.
                </p>
              </div>

              <form
                className="px-6 py-5"
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  confirmProfileIdAuth();
                }}
              >
                <div className="mb-4">
                  <div className="text-[11px] text-ctrl-text2 mb-1.5">
                    Heslo
                  </div>
                  <div className="relative">
                    <input
                      className={cn(profileIdInputCls, "pr-10")}
                      type={profileIdPasswordVisible ? "text" : "password"}
                      name="profile-id-verification"
                      placeholder="Tvé heslo..."
                      value={profileIdPassword}
                      onChange={(e) => setProfileIdPassword(e.target.value)}
                      autoComplete="off"
                      autoFocus
                      disabled={profileIdAuthLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setProfileIdPasswordVisible((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-ctrl-text2 transition-colors hover:text-ctrl-text disabled:opacity-50"
                      aria-label={
                        profileIdPasswordVisible
                          ? "Skrýt heslo"
                          : "Zobrazit heslo"
                      }
                      disabled={profileIdAuthLoading}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-[18px] h-[18px]"
                        aria-hidden
                      >
                        {profileIdPasswordVisible ? (
                          <>
                            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                            <line x1="2" y1="2" x2="22" y2="22" />
                          </>
                        ) : (
                          <>
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                </div>
                {profileIdAuthError && (
                  <div className="text-ctrl-danger text-[11px] mb-3">
                    // {profileIdAuthError}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={profileIdAuthLoading}
                    className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
                  >
                    {profileIdAuthLoading ? "Ověřuji..." : "Potvrdit"}
                  </button>
                  <button
                    type="button"
                    onClick={closeProfileIdAuth}
                    disabled={profileIdAuthLoading}
                    className="py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
                  >
                    Zrušit
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
