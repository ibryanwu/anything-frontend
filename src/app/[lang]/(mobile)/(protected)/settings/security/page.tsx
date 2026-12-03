import SettingsSecurityView from '@/views/mobile/settings/SettingsSecurityView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsSecurityPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsSecurityView dictionary={dictionary} />
}