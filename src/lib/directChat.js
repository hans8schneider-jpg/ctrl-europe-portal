export function orderedPair(leftId, rightId) {
  const left = String(leftId).toLowerCase()
  const right = String(rightId).toLowerCase()
  return left < right ? [left, right] : [right, left]
}

export async function listDirectChatPartners(supabase, meId) {
  if (!meId) return []
  const { data, error } = await supabase.rpc('direct_chat_inbox')
  if (error) throw error
  return (data || []).map(row => ({
    conversationId: row.conversation_id,
    otherId: row.other_id,
    lastAt: row.last_at || null,
    unreadCount: Number(row.unread_count) || 0,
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
