export function orderedPair(leftId, rightId) {
  const left = String(leftId).toLowerCase()
  const right = String(rightId).toLowerCase()
  return left < right ? [left, right] : [right, left]
}

export async function listDirectChatPartners(supabase, meId) {
  const { data, error } = await supabase
    .from('direct_conversations')
    .select('user_a, user_b, direct_messages!inner(created_at)')
    .or(`user_a.eq.${meId},user_b.eq.${meId}`)
    .order('created_at', { referencedTable: 'direct_messages', ascending: false })
    .limit(1, { referencedTable: 'direct_messages' })
  if (error) throw error
  const me = String(meId).toLowerCase()
  return (data || []).map(row => ({
    otherId: String(row.user_a).toLowerCase() === me ? row.user_b : row.user_a,
    lastAt: row.direct_messages?.[0]?.created_at || null,
  }))
}

export async function markDirectConversationRead(supabase, userId, conversationId) {
  if (!userId || !conversationId) return
  const { error } = await supabase
    .from('direct_conversation_reads')
    .upsert({
      user_id: userId,
      conversation_id: conversationId,
      last_read_at: new Date().toISOString(),
    }, { onConflict: 'user_id,conversation_id' })
  if (error) throw error
}

export async function fetchPartnerReadAt(supabase, conversationId, meId) {
  if (!conversationId || !meId) return null
  const { data, error } = await supabase
    .from('direct_conversation_reads')
    .select('last_read_at')
    .eq('conversation_id', conversationId)
    .neq('user_id', meId)
    .maybeSingle()
  if (error) throw error
  return data?.last_read_at || null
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
