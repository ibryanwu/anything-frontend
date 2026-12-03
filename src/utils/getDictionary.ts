import 'server-only'

import zhDictionary from '@/data/dictionaries/zh.json'

import { i18n, type Locale } from '@configs/i18n'

export type Dictionary = typeof zhDictionary

const dictionaries: Record<Locale, Dictionary> = {
  zh: zhDictionary
}

export function resolveLocale(locale: string | undefined): Locale {
  if (locale && i18n.locales.includes(locale as Locale)) {
    return locale as Locale
  }

  return i18n.defaultLocale
}

export const getDictionary = async (locale: string | Locale): Promise<Dictionary> => {
  const key = resolveLocale(locale)

  return dictionaries[key]
}