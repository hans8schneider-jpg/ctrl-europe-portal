import { supabase } from '../supabase'

export function normalizeContactEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (email.length < 6 || email.length > 200) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  if (email.endsWith('@users.ctrl.invalid')) return null
  return email
}

export async function verifyAccountEmail(body) {
  const { data, error } = await supabase.functions.invoke('verify-account-email', { body })
  if (!error) return data ?? { message: 'Ověření se nepovedlo. Zkus to znovu.' }
  const context = error.context
  if (context && typeof context.json === 'function') {
    try {
      return await context.json()
    } catch {
      return { message: 'Ověření se nepovedlo. Zkus to znovu.' }
    }
  }
  return { message: 'Ověření se nepovedlo. Zkus to znovu.' }
}
