import { supabase } from '../supabase'

export async function createMember(body) {
  const { data, error } = await supabase.functions.invoke('create-member', { body })
  if (!error) return data ?? { message: 'Člena se nepodařilo přidat.' }
  const context = error.context
  if (context && typeof context.json === 'function') {
    try {
      return await context.json()
    } catch {
      return { message: 'Člena se nepodařilo přidat.' }
    }
  }
  return { message: 'Člena se nepodařilo přidat.' }
}
