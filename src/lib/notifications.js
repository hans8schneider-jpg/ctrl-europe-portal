import { supabase } from '../supabase'
import { inAppAllowedForProfile } from './notificationPreferences'

export function notificationVisibleToProfile(notification, profile) {
  if (!profile || !notification) return false
  // Targeted mention: only visible to the specific user
  if (notification.user_target) {
    return String(notification.user_target) === String(profile.id)
  }
  const target = notification.bucket_target
  if (!target || target === 'all') return true
  const buckets = (profile.memberships ?? []).map(m => m.bucket)
  if (!buckets.length && profile.bucket) buckets.push(profile.bucket)
  return buckets.includes(target)
}

export async function createNotification({
  type,
  title,
  body,
  bucket_target,
  ref_id,
  created_by,
  user_target,
  push_only = false,
}) {
  const { data, error } = await supabase
    .from('notifications')
    .insert([{
      type,
      title,
      body: body || null,
      bucket_target: bucket_target || null,
      ref_id: ref_id != null ? String(ref_id) : null,
      created_by: created_by || null,
      user_target: user_target || null,
      push_only: Boolean(push_only),
    }])
    .select()
    .single()

  if (error) {
    console.error('[notifications] insert failed:', error.message, error)
    return { data: null, error }
  }

  if (data && created_by) {
    const { error: readError } = await markNotificationsRead([data.id], created_by)
    if (readError) console.error('[notifications] mark read failed:', readError.message, readError)
  }

  return { data, error: null }
}

export async function markNotificationsRead(notificationIds, userId) {
  if (!notificationIds?.length || !userId) return { error: null }
  const rows = notificationIds.map(notification_id => ({
    notification_id,
    user_id: userId,
    read_at: new Date().toISOString(),
  }))
  return supabase
    .from('notification_reads')
    .upsert(rows, { onConflict: 'notification_id,user_id' })
}

export async function fetchNotificationsForUser(userId) {
  const [{ data: rows, error: notificationsError }, { data: reads, error: readsError }] = await Promise.all([
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('notification_reads')
      .select('notification_id')
      .eq('user_id', userId),
  ])

  if (notificationsError) {
    console.error('[notifications] fetch failed:', notificationsError.message, notificationsError)
    return { data: [], error: notificationsError }
  }
  if (readsError) {
    console.error('[notifications] reads fetch failed:', readsError.message, readsError)
  }

  const readIds = new Set((reads || []).map(r => String(r.notification_id)))
  const mapped = (rows || []).map(notification => ({
    ...notification,
    read: readIds.has(String(notification.id)),
  }))

  return { data: mapped, error: null }
}

export function buildTaskNotification(task) {
  return {
    type: 'task',
    title: `Nový úkol: ${task.name}`,
    body: task.bucket_target && task.bucket_target !== 'all'
      ? `Buňka ${task.bucket_target}`
      : 'Nový úkol v portálu',
    bucket_target: task.bucket_target === 'all' ? null : task.bucket_target,
    ref_id: task.id != null ? String(task.id) : null,
  }
}

export function buildNewsNotification(news) {
  return {
    type: 'news',
    title: `Nové oznámení: ${news.title}`,
    body: news.body,
    bucket_target: null,
    ref_id: news.id != null ? String(news.id) : null,
  }
}

export function buildEventNotification(event) {
  const when = [event.date, event.time].filter(Boolean).join(' · ')
  return {
    type: 'event',
    title: `Nová akce: ${event.title}`,
    body: when || event.description || null,
    bucket_target: null,
    ref_id: event.id != null ? String(event.id) : null,
  }
}

export function buildMentionNotification({ authorName, bucket, messageText, targetUserId }) {
  const isAll = !targetUserId
  return {
    type: 'mention',
    title: isAll
      ? `${authorName}: @všichni v chatu ${bucket}`
      : `${authorName} tě zmínil/a v chatu`,
    body: messageText || null,
    bucket_target: bucket,
    user_target: targetUserId || null,
  }
}

function previewMessage(messageText, fallback) {
  if (messageText) {
    return messageText.length > 120 ? `${messageText.slice(0, 117)}…` : messageText
  }
  return fallback
}

export function buildChatNotification({ authorName, bucket, messageText, hasAttachments }) {
  return {
    type: 'chat',
    title: `${authorName} · ${bucket}`,
    body: previewMessage(messageText, hasAttachments ? 'Nová zpráva s přílohou' : 'Nová zpráva v chatu'),
    bucket_target: bucket,
    push_only: true,
  }
}

export function buildDirectMessageNotification({ authorName, messageText, recipientId, senderId }) {
  return {
    type: 'direct',
    title: authorName,
    body: previewMessage(messageText, 'Nová zpráva'),
    user_target: recipientId,
    ref_id: senderId,
    bucket_target: null,
  }
}

// DB check constraint allows type "direct", not "group".
// Group chats reuse direct + ref_id "group:<conversationId>".
export const GROUP_NOTIFICATION_REF_PREFIX = 'group:'

export function groupNotificationRef(groupId) {
  return `${GROUP_NOTIFICATION_REF_PREFIX}${groupId}`
}

export function parseGroupNotificationRef(refId) {
  const value = String(refId || '')
  if (!value.toLowerCase().startsWith(GROUP_NOTIFICATION_REF_PREFIX)) return null
  return value.slice(GROUP_NOTIFICATION_REF_PREFIX.length)
}

export function groupIdFromNotification(notification) {
  if (!notification) return null
  if (notification.type === 'group') return notification.ref_id ? String(notification.ref_id) : null
  if (notification.type === 'direct' || notification.type === 'reaction') {
    return parseGroupNotificationRef(notification.ref_id)
  }
  return null
}

export function buildGroupMessageNotification({ authorName, groupName, messageText, recipientId, groupId }) {
  return {
    type: 'direct',
    title: groupName ? `${authorName} · ${groupName}` : authorName,
    body: previewMessage(messageText, 'Nová zpráva'),
    user_target: recipientId,
    ref_id: groupNotificationRef(groupId),
    bucket_target: null,
  }
}

export function buildReactionNotification({
  authorName,
  emoji,
  messageText,
  recipientId,
  reactorId,
  groupId,
  groupName,
}) {
  const where = groupName ? ` ve skupině ${groupName}` : ''
  return {
    type: 'reaction',
    title: `${authorName} reagoval/a ${emoji}${where}`,
    body: previewMessage(messageText, 'Tvá zpráva'),
    user_target: recipientId,
    ref_id: groupId ? groupNotificationRef(groupId) : String(reactorId),
    bucket_target: null,
  }
}

export function filterInAppNotifications(notifications, profile) {
  return notifications.filter(
    n => notificationVisibleToProfile(n, profile) && inAppAllowedForProfile(n, profile),
  )
}
