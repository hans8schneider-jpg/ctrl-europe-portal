export async function listMyGroupConversations(supabase, meId) {
  const { data, error } = await supabase
    .from('group_conversations')
    .select('id, name, member_ids, created_by, created_at')
    .contains('member_ids', [meId])
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function createGroupConversation(supabase, meId, name, otherIds) {
  const memberIds = []
  const seen = new Set()
  for (const id of [meId, ...otherIds]) {
    const key = String(id)
    if (!key || seen.has(key)) continue
    seen.add(key)
    memberIds.push(id)
  }
  const { data, error } = await supabase
    .from('group_conversations')
    .insert([{
      name: name.trim(),
      created_by: meId,
      member_ids: memberIds,
    }])
    .select('id, name, member_ids, created_by, created_at')
    .single()
  if (error) throw error
  return data
}
