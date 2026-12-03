// locale registry. To add a language:
//   1. copy es.ts to xx.ts and translate it (TypeScript flags missing keys)
//   2. add an entry below (flag = ISO country code for react-flagkit)
import en, { type Messages } from './en'
import es from './es'

export type { MessageKey, Messages } from './en'

type LocaleInfo = {
  name: string // shown in its own language
  flag: string
  messages: Messages
}

export const LOCALES = {
  en: { name: 'English', flag: 'GB', messages: en },
  es: { name: 'Español', flag: 'ES', messages: es },
} satisfies Record<string, LocaleInfo>

export type Locale = keyof typeof LOCALES

export const LOCALE_CODES = Object.keys(LOCALES) as Locale[]
export const DEFAULT_LOCALE: Locale = 'en'

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && value in LOCALES
