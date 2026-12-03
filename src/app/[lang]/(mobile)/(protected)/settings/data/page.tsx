import SettingsDataView from '@/views/mobile/settings/SettingsDataView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsDataPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsDataView dictionary={dictionary} />
}