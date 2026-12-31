/**
 * photoNotifications.js
 *
 * Best-effort notification fan-out helpers for photo post interactions.
 * Each helper takes a Supabase client plus a payload and inserts at most one
 * notifications row per (recipient, event) using ON CONFLICT DO NOTHING via
 * the (user_id, event_key) unique index from migration 004.
 *
 * MIGRATION-GATED: depends on notifications (migration 004) and the photo
 * tables (migrations 007/008). All errors — including 42P01 relation-missing —
 * are swallowed so notification failures never break the write path.
 */

'use strict'

const { isMissingTable } = require('./apiUtils')

/**
 * Shared insert. Returns true when a row was recorded.
 */
async function insertNotification(
  supabaseClient,
  { recipientId, actorId, category, targetType, targetId, eventKey }
) {
  if (!supabaseClient || !recipientId || !eventKey) return false

  // Never notify the actor about their own action.
  if (actorId && recipientId === actorId) return false

  try {
    const { data, error } = await supabaseClient
      .from('notifications')
      .upsert(
        {
          user_id: recipientId,
          actor_id: actorId || null,
          category,
          target_type: targetType,
          target_id: targetId || null,
          event_key: eventKey,
          is_read: false,
        },
        { onConflict: 'user_id,event_key', ignoreDuplicates: true }
      )
      .select('id')
      .maybeSingle()

    if (error) {
      // Missing table/columns simply mean the migration has not run yet.
      if (!isMissingTable(error)) {
        console.error('photo notification insert failed:', error.message || error)
      }
      return false
    }

    return Boolean(data)
  } catch (error) {
    console.error('photo notification insert threw:', error.message || error)
    return false
  }
}

/**
 * Notify a post's author that a new comment was added.
 *
 * payload: { commentId, postId, recipientId, actorId }
 */
async function notifyNewComment(supabaseClient, payload = {}) {
  const { commentId, postId, recipientId, actorId } = payload

  if (!commentId) return false

  return insertNotification(supabaseClient, {
    recipientId,
    actorId,
    category: 'photo_comment',
    targetType: 'photo_post',
    targetId: postId,
    eventKey: `photo_comment:${commentId}`,
  })
}

/**
 * Notify a post's author that their post was reposted.
 *
 * payload: { repostId, postId, recipientId, actorId }
 */
async function notifyNewRepost(supabaseClient, payload = {}) {
  const { repostId, postId, recipientId, actorId } = payload

  if (!repostId) return false

  return insertNotification(supabaseClient, {
    recipientId,
    actorId,
    category: 'photo_repost',
    targetType: 'photo_post',
    targetId: postId,
    eventKey: `photo_repost:${repostId}`,
  })
}

/**
 * Notify a mentioned user that they were tagged in a post caption.
 *
 * payload: { postId, mentionedUserId, actorId }
 */
async function notifyNewMention(supabaseClient, payload = {}) {
  const { postId, mentionedUserId, actorId } = payload

  if (!postId || !mentionedUserId) return false

  return insertNotification(supabaseClient, {
    recipientId: mentionedUserId,
    actorId,
    category: 'photo_mention',
    targetType: 'photo_post',
    targetId: postId,
    eventKey: `photo_mention:${postId}:${mentionedUserId}`,
  })
}

module.exports = {
  notifyNewComment,
  notifyNewRepost,
  notifyNewMention,
}
