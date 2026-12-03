import type { Metadata } from 'next'

import SettingsHubView from '@/views/mobile/settings/SettingsHubView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '设置'
}

export default async function SettingsPage(props: { params: Promise<{ lang: Locale }> }) {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return <SettingsHubView dictionary={dictionary} />
}