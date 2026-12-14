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
