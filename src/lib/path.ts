import { i18n } from '@configs/i18n'

export const getNormalizedPath = (pathname: string) => {
  const segments = pathname.split('/').filter(Boolean)

  if (segments.length === 0) {
    return '/'
  }

  const [firstSegment, ...restSegments] = segments

  if (i18n.locales.includes(firstSegment as (typeof i18n)['locales'][number])) {
    return `/${restSegments.join('/')}` || '/'
  }

  return pathname
}