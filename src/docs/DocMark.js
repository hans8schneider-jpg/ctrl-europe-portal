export function DocMark({ brand = false, compact = false }) {
  const kind = brand ? 'ctrl-docs-brandmark' : compact ? 'ctrl-docs-icon is-compact' : 'ctrl-docs-icon'
  return (
    <span className={kind} aria-hidden>
      <img src="/docs-logo.svg" alt="" />
    </span>
  )
}
