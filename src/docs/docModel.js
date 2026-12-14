export const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] }

function nodeHasText(node) {
  if (!node || typeof node !== 'object') return false
  if (typeof node.text === 'string' && node.text.trim() !== '') return true
  if (!Array.isArray(node.content)) return false
  return node.content.some(nodeHasText)
}

export function isEmptyDoc(content) {
  if (!content || typeof content !== 'object') return true
  return !nodeHasText(content)
}

function nodeText(node) {
  if (!node || typeof node !== 'object') return ''
  if (node.type === 'text') return node.text || ''
  if (!Array.isArray(node.content)) return ''
  return node.content.map(nodeText).join('')
}

export function previewText(content, limit = 240) {
  const lines = []
  const blocks = Array.isArray(content?.content) ? content.content : []
  for (const block of blocks) {
    const text = nodeText(block).replace(/\s+/g, ' ').trim()
    if (text) lines.push(text)
    if (lines.join(' ').length >= limit) break
  }
  return lines.join('\n').slice(0, limit)
}

export function headingOutline(content) {
  const headings = []
  const blocks = Array.isArray(content?.content) ? content.content : []
  for (const block of blocks) {
    if (block?.type !== 'heading') continue
    const text = nodeText(block).replace(/\s+/g, ' ').trim()
    if (!text) continue
    headings.push({ level: block.attrs?.level || 1, text })
  }
  return headings
}
