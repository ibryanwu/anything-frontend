import { redirect } from 'next/navigation'

import type { Locale } from '@configs/i18n'
import themeConfig from '@configs/themeConfig'
import { getLocalizedUrl } from '@/utils/i18n'
import { hasCareAuth } from '@/hocs/AuthGuard'

export default async function LangHomePage(props: { params: Promise<{ lang: Locale }> }) {
  const params = await props.params
  const authed = await hasCareAuth()

  if (authed) {
    redirect(getLocalizedUrl(themeConfig.homePageUrl, params.lang))
  }

  redirect(getLocalizedUrl('/login', params.lang))
}