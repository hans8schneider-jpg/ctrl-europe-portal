const COOKIE_DOMAIN = '.ctrl-portal.xyz'
const COOKIE_MAX_AGE = 31536000
const MAX_ENCODED_VALUE = 3179

function sharesPortalCookie(hostname) {
  return hostname === 'ctrl-portal.xyz' || hostname.endsWith('.ctrl-portal.xyz')
}

function cookieFlags(maxAge) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  return `; Domain=${COOKIE_DOMAIN}; Path=/; SameSite=Lax${secure}; Max-Age=${maxAge}`
}

function readCookies() {
  const map = new Map()
  const raw = document.cookie
  if (!raw) return map
  const pieces = raw.split(';')
  for (let i = 0; i < pieces.length; i += 1) {
    const piece = pieces[i].trim()
    if (!piece) continue
    const eq = piece.indexOf('=')
    const rawName = eq === -1 ? piece : piece.slice(0, eq)
    const rawValue = eq === -1 ? '' : piece.slice(eq + 1)
    let name = rawName
    let value = rawValue
    try {
      name = decodeURIComponent(rawName)
    } catch (e) {
      name = rawName
    }
    try {
      value = decodeURIComponent(rawValue)
    } catch (e) {
      value = rawValue
    }
    map.set(name, value)
  }
  return map
}

function writeCookie(name, value, maxAge) {
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}${cookieFlags(maxAge)}`
}

function deleteCookie(name) {
  writeCookie(name, '', 0)
}

function splitValue(value) {
  const encoded = encodeURIComponent(value)
  if (encoded.length <= MAX_ENCODED_VALUE) return [value]

  const chunks = []
  let rest = value
  while (rest.length > 0) {
    const restEncoded = encodeURIComponent(rest)
    let head = restEncoded.slice(0, MAX_ENCODED_VALUE)
    let percent = head.lastIndexOf('%')
    if (percent > head.length - 3) head = head.slice(0, percent)

    let decoded = ''
    while (head.length > 0) {
      try {
        decoded = decodeURIComponent(head)
        break
      } catch (e) {
        percent = head.lastIndexOf('%')
        head = head.slice(0, percent === -1 ? head.length - 1 : percent)
        decoded = ''
      }
    }

    if (!decoded) {
      decoded = rest.slice(0, 1)
    }

    chunks.push(decoded)
    rest = rest.slice(decoded.length)
  }
  return chunks
}

function deleteChunks(key) {
  const cookies = readCookies()
  for (let i = 0; ; i += 1) {
    const name = `${key}.${i}`
    if (!cookies.has(name)) return
    deleteCookie(name)
    if (readCookies().has(name)) return
  }
}

function createCookieStorage() {
  const storage = {
    getItem(key) {
      const cookies = readCookies()
      const direct = cookies.has(key) ? cookies.get(key) : null
      let value = null

      if (direct) {
        value = direct
      } else if (direct == null) {
        let combined = ''
        let sawChunk = false
        for (let i = 0; ; i += 1) {
          const name = `${key}.${i}`
          if (!cookies.has(name)) break
          combined += cookies.get(name)
          sawChunk = true
        }
        if (sawChunk) value = combined
      }

      if (value) return value

      let legacy = null
      try {
        legacy = window.localStorage.getItem(key)
      } catch (e) {
        legacy = null
      }
      if (legacy != null) {
        storage.setItem(key, legacy)
        try {
          window.localStorage.removeItem(key)
        } catch (e) {
          /* session stays in the cookie even if the old key cannot be removed */
        }
        return legacy
      }
      return null
    },

    setItem(key, value) {
      const stringValue = String(value)
      const chunks = splitValue(stringValue)
      if (chunks.length === 1) {
        writeCookie(key, chunks[0], COOKIE_MAX_AGE)
        deleteChunks(key)
        return
      }
      deleteCookie(key)
      for (let i = 0; i < chunks.length; i += 1) {
        writeCookie(`${key}.${i}`, chunks[i], COOKIE_MAX_AGE)
      }
      const cookies = readCookies()
      for (let i = chunks.length; ; i += 1) {
        const name = `${key}.${i}`
        if (!cookies.has(name)) break
        deleteCookie(name)
        if (readCookies().has(name)) break
      }
    },

    removeItem(key) {
      deleteCookie(key)
      deleteChunks(key)
      try {
        window.localStorage.removeItem(key)
      } catch (e) {
        /* cookie is already gone */
      }
    },
  }
  return storage
}

export function createAuthStorage() {
  if (typeof window === 'undefined') {
    return {
      getItem() {
        return null
      },
      setItem() {},
      removeItem() {},
    }
  }
  if (!sharesPortalCookie(window.location.hostname)) return window.localStorage
  return createCookieStorage()
}
