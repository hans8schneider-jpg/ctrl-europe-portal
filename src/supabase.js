import { createClient } from '@supabase/supabase-js'
import { createAuthStorage } from './lib/authStorage'

const RECOVERY_KEY = 'ctrl-password-recovery'

function recoveryInUrl() {
  if (typeof window === 'undefined') return false
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  return hash.get('type') === 'recovery' || query.get('type') === 'recovery'
}

if (recoveryInUrl()) sessionStorage.setItem(RECOVERY_KEY, '1')

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL
const supabaseKey = process.env.REACT_APP_SUPABASE_ANON_KEY
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: createAuthStorage(),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') sessionStorage.setItem(RECOVERY_KEY, '1')
})

export function isPasswordRecoveryPending() {
  return sessionStorage.getItem(RECOVERY_KEY) === '1'
}

export function clearPasswordRecovery() {
  sessionStorage.removeItem(RECOVERY_KEY)
}
