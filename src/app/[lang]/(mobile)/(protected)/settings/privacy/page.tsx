import SettingsPrivacyView from '@/views/mobile/settings/SettingsPrivacyView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsPrivacyPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsPrivacyView dictionary={dictionary} />
}