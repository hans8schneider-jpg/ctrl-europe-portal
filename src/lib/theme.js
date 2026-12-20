import { useEffect, useState } from 'react'

const STORAGE_KEY = 'ctrl-theme'
const META_COLORS = { dark: '#080b16', light: '#e4dfd8' }
const listeners = new Set()

export function getTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[theme])
}

export function setTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {}
  applyTheme(theme)
  listeners.forEach(fn => fn(theme))
}

export function useTheme() {
  const [theme, setThemeState] = useState(getTheme)

  useEffect(() => {
    listeners.add(setThemeState)
    const onStorage = e => {
      if (e.key !== STORAGE_KEY) return
      const next = getTheme()
      applyTheme(next)
      setThemeState(next)
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(setThemeState)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return [theme, setTheme]
}
