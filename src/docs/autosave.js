import { useEffect, useRef } from 'react'

const SAVE_DELAY_MS = 1200

export function useAutosave({ enabled, save, onStatus, onConflict }) {
  const enabledRef = useRef(enabled)
  const saveRef = useRef(save)
  const onStatusRef = useRef(onStatus)
  const onConflictRef = useRef(onConflict)
  const dirtyRef = useRef(false)
  const conflictRef = useRef(false)
  const lockRef = useRef(false)
  const aliveRef = useRef(false)
  const timerRef = useRef(null)
  const chainRef = useRef(Promise.resolve())
  const epochRef = useRef(0)
  const updatedAtRef = useRef(null)
  const titleRef = useRef('')
  const contentRef = useRef(null)
  const runRef = useRef(async () => {})
  const flushRef = useRef(() => chainRef.current)

  enabledRef.current = enabled
  saveRef.current = save
  onStatusRef.current = onStatus
  onConflictRef.current = onConflict

  const emitStatus = (value) => {
    if (aliveRef.current && onStatusRef.current) onStatusRef.current(value)
  }

  const schedule = () => {
    if (!enabledRef.current || conflictRef.current || lockRef.current) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      enqueue()
    }, SAVE_DELAY_MS)
  }

  const enqueue = () => {
    chainRef.current = chainRef.current.then(() => runRef.current()).catch(() => {})
    return chainRef.current
  }

  const run = async () => {
    const epoch = epochRef.current
    if (!dirtyRef.current || conflictRef.current || !enabledRef.current) return
    if (contentRef.current == null || updatedAtRef.current == null) return
    const title = titleRef.current
    const content = contentRef.current
    const expected = updatedAtRef.current
    dirtyRef.current = false
    emitStatus('saving')
    let result
    try {
      result = await saveRef.current({ title, content, expected })
    } catch {
      if (epochRef.current !== epoch) return
      dirtyRef.current = true
      if (aliveRef.current) {
        emitStatus('error')
        schedule()
      }
      return
    }
    if (epochRef.current !== epoch) return
    if (!result || !result.updatedAt) {
      conflictRef.current = true
      dirtyRef.current = false
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (aliveRef.current && onConflictRef.current) onConflictRef.current()
      return
    }
    updatedAtRef.current = result.updatedAt
    const changed = titleRef.current !== title || contentRef.current !== content
    if (changed) {
      dirtyRef.current = true
      if (aliveRef.current && !lockRef.current) schedule()
      else if (!aliveRef.current) await runRef.current()
      return
    }
    emitStatus('saved')
  }

  runRef.current = run

  const flushPending = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (dirtyRef.current && !conflictRef.current && enabledRef.current) enqueue()
    return chainRef.current
  }

  flushRef.current = flushPending

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      flushRef.current()
    }
  }, [])

  return {
    updatedAtRef,
    titleRef,
    contentRef,
    hydrate({ title, content, updatedAt }) {
      titleRef.current = title ?? ''
      contentRef.current = content
      updatedAtRef.current = updatedAt ?? null
      dirtyRef.current = false
      conflictRef.current = false
    },
    markTitle(title) {
      titleRef.current = title
      if (!enabledRef.current || conflictRef.current) return
      dirtyRef.current = true
      emitStatus('')
      schedule()
    },
    markContent(content) {
      contentRef.current = content
      if (!enabledRef.current || conflictRef.current) return
      dirtyRef.current = true
      emitStatus('')
      schedule()
    },
    setUpdatedAt(updatedAt) {
      if (updatedAt) updatedAtRef.current = updatedAt
    },
    flushAndLock() {
      lockRef.current = true
      return flushPending()
    },
    unlock() {
      lockRef.current = false
      if (dirtyRef.current && !conflictRef.current && enabledRef.current) schedule()
    },
    discardLocal() {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      epochRef.current += 1
      dirtyRef.current = false
      conflictRef.current = false
    },
    whenIdle() {
      return chainRef.current
    },
  }
}
