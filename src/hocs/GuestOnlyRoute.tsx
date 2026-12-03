import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'

import type { ChildrenType } from '@core/types'
import type { Locale } from '@configs/i18n'
import themeConfig from '@configs/themeConfig'
import { getLocalizedUrl } from '@/utils/i18n'
import { AUTH_TOKEN_KEY } from '@/lib/constants'

const GuestOnlyRoute = async ({ children, lang }: ChildrenType & { lang: Locale }) => {
  const cookieStore = await cookies()
  const hasToken = Boolean(cookieStore.get(AUTH_TOKEN_KEY)?.value)

  if (hasToken) {
    redirect(getLocalizedUrl(themeConfig.homePageUrl, lang))
  }

  return <>{children}</>
}

export default GuestOnlyRoute