import { cookies } from 'next/headers'

import type { Locale } from '@configs/i18n'
import type { ChildrenType } from '@core/types'

import AuthRedirect from '@/components/AuthRedirect'
import { AUTH_TOKEN_KEY } from '@/lib/constants'

export async function hasCareAuth(): Promise<boolean> {
  const cookieStore = await cookies()
  return Boolean(cookieStore.get(AUTH_TOKEN_KEY)?.value)
}

export default async function AuthGuard({ children, locale }: ChildrenType & { locale: Locale }) {
  const ok = await hasCareAuth()

  return <>{ok ? children : <AuthRedirect lang={locale} />}</>
}