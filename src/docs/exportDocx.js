import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  TextRun,
} from 'docx'
import saveAs from 'file-saver'

const HEADING = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
}

function downloadName(title) {
  const cleaned = String(title || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${cleaned || 'dokument'}.docx`
}

function marksOf(node) {
  return Array.isArray(node?.marks) ? node.marks : []
}

function hex(value) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(value || '').trim())
  return match ? match[1].toUpperCase() : undefined
}

const ALIGN = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
}

function inlineRuns(node) {
  const runs = []
  const content = Array.isArray(node?.content) ? node.content : []
  content.forEach(child => {
    if (!child || typeof child !== 'object') return
    if (child.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }))
      return
    }
    if (child.type !== 'text') return
    const text = typeof child.text === 'string' ? child.text : ''
    if (!text) return
    const marks = marksOf(child)
    const link = marks.find(mark => mark && mark.type === 'link' && mark.attrs && mark.attrs.href)
    const style = marks.find(mark => mark && mark.type === 'textStyle')
    const color = hex(style && style.attrs && style.attrs.color)
    const highlight = marks.find(mark => mark && mark.type === 'highlight')
    const fill = hex(highlight && highlight.attrs && highlight.attrs.color) || (highlight ? 'FFF475' : undefined)
    const run = new TextRun({
      text,
      color,
      shading: fill ? { type: ShadingType.CLEAR, fill, color: 'auto' } : undefined,
      subScript: marks.some(mark => mark && mark.type === 'subscript') || undefined,
      superScript: marks.some(mark => mark && mark.type === 'superscript') || undefined,
      font: node.type === 'codeBlock' ? 'Courier New' : undefined,
      bold: marks.some(mark => mark && mark.type === 'bold'),
      italics: marks.some(mark => mark && mark.type === 'italic'),
      strike: marks.some(mark => mark && mark.type === 'strike'),
      underline: marks.some(mark => mark && mark.type === 'underline') ? {} : undefined,
      style: link ? 'Hyperlink' : undefined,
    })
    if (link) {
      runs.push(new ExternalHyperlink({
        link: String(link.attrs.href),
        children: [run],
      }))
    } else {
      runs.push(run)
    }
  })
  return runs
}

function paragraphFrom(node, extra) {
  const children = inlineRuns(node)
  const align = ALIGN[node?.attrs?.textAlign]
  return new Paragraph({
    ...(align ? { alignment: align } : {}),
    ...extra,
    children: children.length ? children : [new TextRun('')],
  })
}

function addOrderedConfig(ctx, start, depth) {
  const reference = `ol-${ctx.n}`
  ctx.n += 1
  const left = 720 * (depth + 1)
  ctx.configs.push({
    reference,
    levels: [
      {
        level: 0,
        format: LevelFormat.DECIMAL,
        text: '%1.',
        alignment: AlignmentType.LEFT,
        start: start > 0 ? start : 1,
        style: {
          paragraph: { indent: { left, hanging: 360 } },
        },
      },
    ],
  })
  return reference
}

function blocksFrom(node, ctx, depth) {
  if (!node || typeof node !== 'object') return []
  if (node.type === 'doc') {
    return (Array.isArray(node.content) ? node.content : []).flatMap(child => blocksFrom(child, ctx, depth))
  }
  if (node.type === 'paragraph') return [paragraphFrom(node)]
  if (node.type === 'heading') {
    const level = Number(node.attrs && node.attrs.level) || 1
    return [paragraphFrom(node, { heading: HEADING[level] || HeadingLevel.HEADING_3 })]
  }
  if (node.type === 'blockquote') {
    return (Array.isArray(node.content) ? node.content : []).flatMap(child => (
      child && child.type === 'paragraph'
        ? [paragraphFrom(child, { indent: { left: 720 } })]
        : blocksFrom(child, ctx, depth)
    ))
  }
  if (node.type === 'horizontalRule') {
    return [new Paragraph({
      border: { bottom: { style: 'single', size: 6, space: 1, color: 'BBBBBB' } },
      children: [new TextRun('')],
    })]
  }
  if (node.type === 'bulletList') {
    return (Array.isArray(node.content) ? node.content : []).flatMap(item => (
      listItemBlocks(item, ctx, { bullet: { level: Math.min(depth, 8) } }, depth)
    ))
  }
  if (node.type === 'orderedList') {
    const start = Number(node.attrs && node.attrs.start) || 1
    const reference = addOrderedConfig(ctx, start, depth)
    return (Array.isArray(node.content) ? node.content : []).flatMap(item => (
      listItemBlocks(item, ctx, { numbering: { reference, level: 0 } }, depth)
    ))
  }
  if (Array.isArray(node.content) && node.content.length) {
    const inline = node.content.every(child => child && (child.type === 'text' || child.type === 'hardBreak'))
    if (inline) return [paragraphFrom(node)]
    return node.content.flatMap(child => blocksFrom(child, ctx, depth))
  }
  return []
}

function listItemBlocks(item, ctx, listProps, depth) {
  const children = Array.isArray(item?.content) ? item.content : []
  const out = []
  let used = false
  children.forEach(child => {
    if (!child || typeof child !== 'object') return
    if (child.type === 'paragraph' || child.type === 'heading') {
      const extra = used ? { indent: { left: 720 * (depth + 1) } } : listProps
      used = true
      if (child.type === 'heading' && used && extra === listProps) {
        out.push(paragraphFrom(child, {
          ...listProps,
          heading: HEADING[Number(child.attrs && child.attrs.level) || 1] || HeadingLevel.HEADING_3,
        }))
      } else {
        out.push(paragraphFrom(child, extra))
      }
      return
    }
    out.push(...blocksFrom(child, ctx, depth + 1))
  })
  if (!out.length) out.push(new Paragraph({ ...listProps, children: [new TextRun('')] }))
  return out
}

export async function exportDocx(title, content) {
  const ctx = { n: 1, configs: [] }
  const children = []
  const label = typeof title === 'string' ? title.trim() : ''
  if (label) {
    children.push(new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun(label)],
    }))
  }
  children.push(...blocksFrom(content, ctx, 0))
  if (!children.length) children.push(new Paragraph({ children: [new TextRun('')] }))

  const doc = new Document({
    numbering: ctx.configs.length ? { config: ctx.configs } : undefined,
    sections: [{ children }],
  })
  const blob = await Packer.toBlob(doc)
  saveAs(blob, downloadName(label))
}
