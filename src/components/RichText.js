import { Fragment } from 'react'
import { cn } from '../lib/utils'

const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g
const BULLET_RE = /^\s*[*\-•]\s+(.*)$/
const ORDERED_RE = /^\s*(\d+)[.)]\s+(.*)$/
const RULE_RE = /^\s*[-—–_*]{3,}\s*$/

function defaultRenderText(text, key, linkCls) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={`${key}-${i}`}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className={cn('underline underline-offset-2 break-all', linkCls)}
        onClick={e => e.stopPropagation()}
      >
        {part}
      </a>
    ) : (
      <Fragment key={`${key}-${i}`}>{part}</Fragment>
    )
  )
}

function renderInline(text, keyPrefix, renderText, linkCls, codeCls) {
  return text.split(INLINE_RE).map((part, i) => {
    const key = `${keyPrefix}-${i}`
    if (!part) return null
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key} className="font-semibold">{renderText(part.slice(2, -2), key, linkCls)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={key} className={cn('px-1 py-px rounded text-[0.92em] font-mono', codeCls)}>
          {part.slice(1, -1)}
        </code>
      )
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
    if (link) {
      return (
        <a
          key={key}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className={cn('underline underline-offset-2', linkCls)}
          onClick={e => e.stopPropagation()}
        >
          {link[1]}
        </a>
      )
    }
    return <Fragment key={key}>{renderText(part, key, linkCls)}</Fragment>
  })
}

function parseBlocks(text) {
  const blocks = []
  for (const line of text.split('\n')) {
    const bullet = line.match(BULLET_RE)
    const ordered = !bullet && line.match(ORDERED_RE)
    const last = blocks[blocks.length - 1]
    if (bullet) {
      if (last?.type === 'ul') last.items.push(bullet[1])
      else blocks.push({ type: 'ul', items: [bullet[1]] })
    } else if (ordered) {
      if (last?.type === 'ol') last.items.push(ordered[2])
      else blocks.push({ type: 'ol', start: Number(ordered[1]), items: [ordered[2]] })
    } else if (RULE_RE.test(line)) {
      blocks.push({ type: 'hr' })
    } else if (last?.type === 'p') {
      last.lines.push(line)
    } else {
      blocks.push({ type: 'p', lines: [line] })
    }
  }
  return blocks
    .map(b => (b.type === 'p' ? { ...b, lines: trimEmptyEdges(b.lines) } : b))
    .filter(b => b.type !== 'p' || b.lines.length)
}

function trimEmptyEdges(lines) {
  let start = 0
  let end = lines.length
  while (start < end && !lines[start].trim()) start++
  while (end > start && !lines[end - 1].trim()) end--
  return lines.slice(start, end)
}

/**
 * Lightweight markdown for chat and announcements: paragraphs, bullet and
 * numbered lists, horizontal rules, **bold**, `code` and [label](https://…).
 * `renderText` receives plain-text runs so callers can add mentions etc.
 */
export function RichText({ text, className, renderText, linkCls = 'text-ctrl-accent hover:text-ctrl-accent2', codeCls = 'bg-ctrl-overlay/10' }) {
  if (!text) return null
  const render = renderText || defaultRenderText
  const blocks = parseBlocks(text)
  return (
    <div className={cn('break-words [overflow-wrap:anywhere] space-y-1.5', className)}>
      {blocks.map((block, bi) => {
        const key = `b${bi}`
        if (block.type === 'hr') return <hr key={key} className="border-0 h-px bg-current opacity-20 my-2" />
        if (block.type === 'ul' || block.type === 'ol') {
          const List = block.type
          return (
            <List
              key={key}
              start={block.type === 'ol' ? block.start : undefined}
              className={cn('pl-5 space-y-0.5', block.type === 'ul' ? 'list-disc' : 'list-decimal', 'marker:opacity-60')}
            >
              {block.items.map((item, ii) => (
                <li key={ii}>{renderInline(item, `${key}-${ii}`, render, linkCls, codeCls)}</li>
              ))}
            </List>
          )
        }
        return (
          <p key={key} className="whitespace-pre-wrap">
            {renderInline(block.lines.join('\n'), key, render, linkCls, codeCls)}
          </p>
        )
      })}
    </div>
  )
}
