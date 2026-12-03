import SettingsDisplayView from '@/views/mobile/settings/SettingsDisplayView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsDisplayPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsDisplayView dictionary={dictionary} />
}