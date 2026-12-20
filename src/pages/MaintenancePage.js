export function MaintenancePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgb(var(--ctrl-accent)/0.14)_0%,transparent_70%),rgb(var(--ctrl-bg))]">
      <div className="w-full max-w-[440px] bg-ctrl-panel border border-ctrl-border py-12 px-10 relative overflow-hidden animate-fade-in rounded-xl">
        <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-9 w-auto mb-6" />
        <div className="text-[22px] font-semibold tracking-tight text-ctrl-text mb-3">Dočasně nedostupné</div>
        <p className="text-sm text-ctrl-text2 leading-relaxed mb-6">
          Portál je teď v údržbě. Přihlášení i zbytek webu budou zase k dispozici, jakmile údržba skončí.
        </p>
      </div>
    </div>
  )
}
