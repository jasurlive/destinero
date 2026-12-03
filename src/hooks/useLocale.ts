import { useCallback, useSyncExternalStore } from 'react'
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale, type MessageKey } from '../locales'

// one shared store (like useTheme) so every component re-renders on a language switch.
// first visit: browser language if we have it, else English
const detect = (): Locale => {
  try {
    const saved = localStorage.getItem('locale')
    if (isLocale(saved)) return saved
  } catch {}
  const browser = navigator.language?.slice(0, 2)
  return isLocale(browser) ? browser : DEFAULT_LOCALE
}

let current: Locale = detect()
document.documentElement.lang = current
const listeners = new Set<() => void>()

const setLocale = (locale: Locale) => {
  current = locale
  document.documentElement.lang = locale
  try {
    localStorage.setItem('locale', locale)
  } catch {}
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLocale() {
  const locale = useSyncExternalStore(subscribe, () => current)

  // t('settings.currentTheme', { theme: 'Sage' }) -> "Current theme: Sage"
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      const text = LOCALES[locale].messages[key] ?? key
      return vars ? text.replace(/\{(\w+)\}/g, (m, name) => String(vars[name] ?? m)) : text
    },
    [locale],
  )

  return { locale, setLocale, t }
}
