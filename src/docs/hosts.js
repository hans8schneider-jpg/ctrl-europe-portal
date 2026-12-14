export function isDocsHost() {
  const hostname = window.location.hostname
  return hostname === 'docs.ctrl-portal.xyz' || hostname === 'docs.localhost'
}

export function portalOrigin() {
  const hostname = window.location.hostname
  if (hostname === 'docs.localhost' || hostname === 'localhost') return 'http://localhost:3000'
  return 'https://www.ctrl-portal.xyz'
}

export function docsOrigin() {
  const hostname = window.location.hostname
  if (hostname === 'localhost' || hostname === 'docs.localhost') return 'http://docs.localhost:3000'
  return 'https://docs.ctrl-portal.xyz'
}
