import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../supabase'
import { cn } from '../lib/utils'
import { Sec } from './ui/Sec'
import { PushNotifications } from './PushNotifications'
import {
  NOTIFICATION_PREF_DEFAULTS,
  NOTIFICATION_TYPE_OPTIONS,
  readNotificationPref,
} from '../lib/notificationPreferences'
import { useAppData } from '../context/AppDataContext'

function NotificationInfoDialog({ onClose }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm max-[900px]:bottom-[70px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-info-title"
        className="bg-ctrl-panel border border-ctrl-border rounded-lg w-full max-w-[400px] shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative px-5 pt-5 pb-4 border-b border-ctrl-border">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 w-8 h-8 flex items-center justify-center rounded bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
            aria-label="Zavřít"
          >
            ×
          </button>
          <div id="notification-info-title" className="font-mono text-[9px] tracking-[3px] uppercase text-ctrl-text2 pr-10">
            Jak oznámení fungují
          </div>
        </div>
        <div className="px-5 py-4 space-y-3 text-[13px] text-ctrl-text2 leading-relaxed">
          <p>
            <span className="text-ctrl-text font-medium">Zvonek</span>
            {' '}je seznam v portálu nahoře. Uvidíš ho, když jsi přihlášený. Push k tomu nepotřebuješ.
          </p>
          <p>
            <span className="text-ctrl-text font-medium">Push</span>
            {' '}je upozornění na telefonu nebo počítači, i když portál zavřeš. Nejdřív ho povol na tomto zařízení.
          </p>
          <p>
            U každé položky si zapneš zvlášť, co chceš. Zprávy v chatu buňky jdou jen jako push, a jen když je tu zapneš. Soukromá zpráva a zpráva ve skupině se ukážou ve zvonku i jako push.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ToggleSwitch({ checked, disabled, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative shrink-0 w-10 h-[22px] rounded-full border transition-colors duration-200',
        checked
          ? 'bg-ctrl-accent border-ctrl-accent'
          : 'bg-ctrl-bg2 border-ctrl-border',
        disabled && 'opacity-40 cursor-not-allowed',
        !disabled && 'cursor-pointer hover:border-ctrl-accent/60',
      )}
    >
      <span
        className={cn(
          'absolute top-[2px] left-[2px] w-4 h-4 rounded-full bg-white shadow transition-transform duration-200',
          checked && 'translate-x-[18px]',
        )}
      />
    </button>
  )
}

function NotificationTypeRow({
  label,
  pushOnly,
  pushChecked,
  inappChecked,
  pushDisabled,
  inappDisabled,
  onPushChange,
  onInappChange,
}) {
  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-ctrl-border last:border-b-0">
      <div className="flex-1 min-w-0">
        <span className="text-[13px] font-medium text-ctrl-text">{label}</span>
        {pushOnly && (
          <span className="ml-2 font-mono text-[9px] tracking-wide uppercase text-ctrl-text3">
            jen push
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-12 flex justify-center">
          <ToggleSwitch
            checked={pushChecked}
            disabled={pushDisabled}
            onChange={onPushChange}
            ariaLabel={`${label} — push`}
          />
        </div>
        <div className="w-12 flex justify-center">
          {pushOnly ? (
            <span className="font-mono text-[11px] text-ctrl-text3 leading-[22px]">—</span>
          ) : (
            <ToggleSwitch
              checked={inappChecked}
              disabled={inappDisabled}
              onChange={onInappChange}
              ariaLabel={`${label} — zvonek`}
            />
          )}
        </div>
      </div>
    </div>
  )
}

export function NotificationSettings({ profile }) {
  const { setProfile } = useAppData()
  const [prefs, setPrefs] = useState(() =>
    Object.fromEntries(
      Object.keys(NOTIFICATION_PREF_DEFAULTS).map(key => [
        key,
        readNotificationPref(profile, key),
      ]),
    ),
  )
  const [savingKey, setSavingKey] = useState(null)
  const [error, setError] = useState('')
  const [pushActive, setPushActive] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)

  useEffect(() => {
    setPrefs(
      Object.fromEntries(
        Object.keys(NOTIFICATION_PREF_DEFAULTS).map(key => [
          key,
          readNotificationPref(profile, key),
        ]),
      ),
    )
  }, [profile])

  const updatePref = useCallback(
    async (key, nextValue) => {
      const prevValue = prefs[key]
      setPrefs(current => ({ ...current, [key]: nextValue }))
      setProfile(current => (current ? { ...current, [key]: nextValue } : current))
      setSavingKey(key)
      setError('')

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ [key]: nextValue })
        .eq('id', profile.id)

      setSavingKey(null)
      if (updateError) {
        setPrefs(current => ({ ...current, [key]: prevValue }))
        setProfile(current => (current ? { ...current, [key]: prevValue } : current))
        setError('Nepodařilo se uložit nastavení. Zkus to znovu.')
      }
    },
    [prefs, profile.id, setProfile],
  )

  const pushToggleDisabled = !pushActive

  return (
    <div className="bg-ctrl-panel border border-ctrl-border p-5">
      <Sec>Oznámení</Sec>

      <PushNotifications
        userId={profile.id}
        embedded
        compact
        onPushActiveChange={setPushActive}
      />

      <div className="flex items-end justify-between gap-3 pb-1">
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="shrink-0 font-mono text-[9px] tracking-[1.5px] uppercase py-1.5 px-2.5 border border-ctrl-border text-ctrl-text2 bg-ctrl-bg2/50 cursor-pointer transition-colors hover:border-ctrl-accent hover:text-ctrl-accent"
        >
          Jak to funguje
        </button>
        <div className="flex items-center gap-3 shrink-0">
          <span className="w-12 text-center font-mono text-[8px] tracking-[1px] uppercase text-ctrl-text2">
            Push
          </span>
          <span className="w-12 text-center font-mono text-[8px] tracking-[1px] uppercase text-ctrl-text2">
            Zvonek
          </span>
        </div>
      </div>

      <div>
        {NOTIFICATION_TYPE_OPTIONS.map(option => (
          <NotificationTypeRow
            key={option.pushKey}
            label={option.label}
            pushOnly={option.pushOnly}
            pushChecked={prefs[option.pushKey]}
            inappChecked={option.inappKey ? prefs[option.inappKey] : false}
            pushDisabled={pushToggleDisabled || savingKey === option.pushKey}
            inappDisabled={!option.inappKey || savingKey === option.inappKey}
            onPushChange={value => updatePref(option.pushKey, value)}
            onInappChange={
              option.inappKey ? value => updatePref(option.inappKey, value) : undefined
            }
          />
        ))}
      </div>

      {error && (
        <div className="text-ctrl-danger font-mono text-[11px] mt-3">// {error}</div>
      )}

      {infoOpen && <NotificationInfoDialog onClose={() => setInfoOpen(false)} />}
    </div>
  )
}
