import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

// A4 při 96 dpi: 794 x 1123 px, okraje 96 px (2,54 cm), mezi stránkami mezera 24 px.
export const PAGE = { height: 1123, gap: 24, margin: 96 }

const key = new PluginKey('docsPagination')

function breakElement(height, inline) {
  const el = document.createElement(inline ? 'span' : 'div')
  el.className = inline ? 'docs-page-break docs-page-break-inline' : 'docs-page-break'
  el.contentEditable = 'false'
  el.setAttribute('aria-hidden', 'true')
  el.style.height = `${height}px`
  return el
}

function widget(pos, height, inline) {
  return Decoration.widget(pos, () => breakElement(height, inline), {
    side: -1,
    ignoreSelection: true,
    key: `pb-${pos}-${Math.round(height)}-${inline ? 'i' : 'b'}`,
  })
}

function hasBreaks(view) {
  const set = key.getState(view.state)
  return Boolean(set && set.find().length)
}

function setBreaks(view, set) {
  view.dispatch(view.state.tr.setMeta(key, set).setMeta('addToHistory', false))
}

function collectUnits(doc) {
  const units = []
  doc.forEach((node, offset) => {
    const name = node.type.name
    if (name === 'bulletList' || name === 'orderedList') {
      node.forEach((item, itemOffset) => {
        units.push({ pos: offset + 1 + itemOffset, kind: 'block' })
      })
      return
    }
    units.push({ pos: offset, kind: name === 'paragraph' ? 'text' : 'block' })
  })
  return units
}

function layout(view) {
  if (view.isDestroyed) return
  const root = view.dom
  if (hasBreaks(view)) setBreaks(view, DecorationSet.empty)

  const paged = window.matchMedia('(min-width: 801px)').matches
  if (!paged) {
    root.style.minHeight = ''
    return
  }

  const { height: P, gap: G, margin: M } = PAGE
  const contentHeight = P - 2 * M
  const rootTop = root.getBoundingClientRect().top
  const lineHeight = parseFloat(window.getComputedStyle(root).lineHeight) || 22

  const decorations = []
  let shift = 0
  let pageEnd = M + contentHeight
  let pages = 1
  const nextPageTop = () => pageEnd + G + 2 * M
  const advancePage = () => {
    pageEnd += P + G
    pages += 1
  }

  collectUnits(view.state.doc).forEach(unit => {
    const el = view.nodeDOM(unit.pos)
    if (!(el instanceof HTMLElement)) return
    const rect = el.getBoundingClientRect()
    const top = rect.top - rootTop
    const height = rect.height

    if (unit.kind === 'text') {
      const lines = Math.max(1, Math.round(height / lineHeight))
      let done = 0
      for (let guard = 0; guard < 200; guard += 1) {
        const bottom = top + shift + height
        if (bottom <= pageEnd) break
        const currentTop = top + shift + done * lineHeight
        const remaining = lines - done
        let fit = Math.floor((pageEnd - currentTop) / lineHeight)
        if (remaining - fit < 2) fit = remaining - 2
        if (fit < 2 && done === 0) fit = 0
        if (fit <= 0) {
          if (done > 0) break
          const spacer = nextPageTop() - (top + shift)
          decorations.push(widget(unit.pos, spacer, false))
          shift += spacer
          advancePage()
          continue
        }
        const lineY = top + (done + fit) * lineHeight + lineHeight / 2
        const found = view.posAtCoords({ left: rect.left + 0.5, top: rootTop + lineY })
        if (!found || found.pos <= unit.pos + 1) {
          if (done > 0) break
          const spacer = nextPageTop() - (top + shift)
          decorations.push(widget(unit.pos, spacer, false))
          shift += spacer
          advancePage()
          continue
        }
        const spacer = nextPageTop() - (top + shift + (done + fit) * lineHeight)
        decorations.push(widget(found.pos, spacer, true))
        shift += spacer
        advancePage()
        done += fit
      }
      return
    }

    if (top + shift + height > pageEnd) {
      const spacer = nextPageTop() - (top + shift)
      if (spacer > 0 && top + shift > M) {
        decorations.push(widget(unit.pos, spacer, false))
        shift += spacer
        advancePage()
      }
      while (top + shift + height > pageEnd) advancePage()
    }
  })

  root.style.minHeight = `${pages * (P + G) - G}px`
  if (decorations.length) setBreaks(view, DecorationSet.create(view.state.doc, decorations))
}

export const Pagination = Extension.create({
  name: 'docsPagination',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const next = tr.getMeta(key)
            if (next) return next
            return set.map(tr.mapping, tr.doc)
          },
        },
        props: {
          decorations(state) {
            return key.getState(state)
          },
        },
        view(view) {
          let frame = 0
          const run = () => {
            frame = 0
            layout(view)
          }
          const schedule = () => {
            if (!frame) frame = window.requestAnimationFrame(run)
          }
          window.addEventListener('resize', schedule)
          schedule()
          return {
            update(nextView, prevState) {
              if (!prevState.doc.eq(nextView.state.doc)) schedule()
            },
            destroy() {
              window.removeEventListener('resize', schedule)
              if (frame) window.cancelAnimationFrame(frame)
            },
          }
        },
      }),
    ]
  },
})
