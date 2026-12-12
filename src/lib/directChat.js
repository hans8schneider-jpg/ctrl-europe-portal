export function orderedPair(leftId, rightId) {
  const left = String(leftId).toLowerCase()
  const right = String(rightId).toLowerCase()
  return left < right ? [left, right] : [right, left]
}

export async function findDirectConversation(supabase, meId, otherId) {
  const [userA, userB] = orderedPair(meId, otherId)
  const { data, error } = await supabase
    .from('direct_conversations')
    .select('id')
    .eq('user_a', userA)
    .eq('user_b', userB)
    .maybeSingle()
  if (error) throw error
  return data?.id ?? null
}

export async function ensureDirectConversation(supabase, meId, otherId) {
  const existing = await findDirectConversation(supabase, meId, otherId)
  if (existing) return existing
  const [userA, userB] = orderedPair(meId, otherId)
  const { data, error } = await supabase
    .from('direct_conversations')
    .insert([{ user_a: userA, user_b: userB }])
    .select('id')
    .single()
  if (!error) return data.id
  if (error.code === '23505') {
    const again = await findDirectConversation(supabase, meId, otherId)
    if (again) return again
  }
  throw error
}
