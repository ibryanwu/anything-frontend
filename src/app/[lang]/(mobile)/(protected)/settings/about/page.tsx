import SettingsAboutView from '@/views/mobile/settings/SettingsAboutView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsAboutPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsAboutView dictionary={dictionary} />
}