import { supabase } from '../supabase'

export async function notifyPasswordChanged() {
  const { data, error } = await supabase.functions.invoke('notify-password-changed', { body: {} })
  if (error || !data?.sent) return { sent: false }
  return { sent: true }
}
