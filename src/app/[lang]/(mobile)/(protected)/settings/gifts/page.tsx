import SettingsGiftsView from '@/views/mobile/settings/SettingsGiftsView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsGiftsPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsGiftsView dictionary={dictionary} />
}