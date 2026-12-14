export async function listMyGroupConversations(supabase, meId) {
  const { data, error } = await supabase
    .from('group_conversations')
    .select('id, name, member_ids, created_by, created_at')
    .contains('member_ids', [meId])
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export function uniqueMemberIds(ids) {
  const memberIds = []
  const seen = new Set()
  for (const id of ids) {
    const key = String(id).toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    memberIds.push(id)
  }
  return memberIds
}

export async function createGroupConversation(supabase, meId, name, otherIds) {
  const memberIds = uniqueMemberIds([meId, ...otherIds])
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

export async function updateGroupMembers(supabase, conversationId, memberIds) {
  const next = uniqueMemberIds(memberIds)
  const { data, error } = await supabase
    .from('group_conversations')
    .update({ member_ids: next })
    .eq('id', conversationId)
    .select('id, name, member_ids, created_by, created_at')
    .maybeSingle()
  if (error) throw error
  if (!data) {
    const denied = new Error('Úpravu členů zablokovalo oprávnění v databázi — spusť supabase/group-members-rls.sql.')
    denied.code = '42501'
    throw denied
  }
  return data
}
