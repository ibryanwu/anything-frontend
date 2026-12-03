'use client'

import { useToken } from '@/lib/hooks/use-token'
import { getNormalizedPath } from '@/lib/path'
import { useRouter, usePathname } from 'next/navigation'
import { Fragment, useEffect } from 'react'

import { i18n, type Locale } from '@configs/i18n'

const publicRoutes = ['login', 'register', 'forgot-password']

export default function TokenCheckProvider({ children }: { children: React.ReactNode }) {
  const { hasToken } = useToken()
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (typeof window === 'undefined') return

    const normalizedPath = pathname ? getNormalizedPath(pathname) : ''
    const isPublic = publicRoutes.some(
      route => normalizedPath === `/${route}` || normalizedPath.startsWith(`/${route}/`)
    )

    if (!hasToken() && !isPublic) {
      const segments = pathname?.split('/').filter(Boolean) ?? []
      const first = segments[0]
      const locale: Locale =
        first && i18n.locales.includes(first as Locale) ? (first as Locale) : i18n.defaultLocale
      router.push(`/${locale}/login`)
    }
  }, [pathname, hasToken, router])

  return <Fragment>{children}</Fragment>
}