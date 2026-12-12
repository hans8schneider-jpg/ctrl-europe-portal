import { supabase } from '../supabase'

async function callPasswordReset(body) {
  const { data, error } = await supabase.functions.invoke('send-password-reset', { body })
  if (!error) return data ?? { message: 'Reset hesla se nepovedl. Zkus to znovu.' }
  const context = error.context
  if (context && typeof context.json === 'function') {
    try {
      return await context.json()
    } catch {
      return { message: 'Reset hesla se nepovedl. Zkus to znovu.' }
    }
  }
  return { message: 'Reset hesla se nepovedl. Zkus to znovu.' }
}

export async function loadPasswordResetReadiness() {
  const data = await callPasswordReset({ action: 'readiness' })
  if (!Array.isArray(data?.ready_ids)) {
    return { readyIds: null, message: data?.message || 'Seznam účtů se nepodařilo načíst.' }
  }
  return { readyIds: new Set(data.ready_ids.map(String)), message: null }
}

export async function sendPasswordReset(userId) {
  const data = await callPasswordReset({ action: 'send', user_id: userId })
  if (data?.sent) return { sent: true, message: null }
  return { sent: false, message: data?.message || 'E-mail se nepodařilo odeslat.' }
}
