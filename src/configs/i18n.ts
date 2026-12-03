export const i18n = {
  defaultLocale: 'zh',
  locales: ['zh'],
  langDirection: {
    zh: 'ltr'
  }
} as const

export type Locale = (typeof i18n)['locales'][number]