const SNIPPET_MAX = 120

export function replySnippetFromMessage(message) {
  const text = (message?.text || '').trim().replace(/\s+/g, ' ')
  if (text) {
    return text.length > SNIPPET_MAX ? `${text.slice(0, SNIPPET_MAX - 1)}…` : text
  }
  if (message?.attachments?.length) return '📎 Příloha'
  return 'Zpráva'
}

export function buildReplySnapshot(message, authorName) {
  if (!message?.id) return null
  return {
    reply_to_id: message.id,
    reply_to_author_name: authorName || 'Neznámý',
    reply_to_snippet: replySnippetFromMessage(message),
  }
}

export function hasReplyQuote(message) {
  return Boolean(message?.reply_to_author_name || message?.reply_to_snippet)
}
