import SettingsAppearanceView from '@/views/mobile/settings/SettingsAppearanceView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsAppearancePage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsAppearanceView dictionary={dictionary} />
}