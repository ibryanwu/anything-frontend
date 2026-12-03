import SettingsAccountView from '@/views/mobile/settings/SettingsAccountView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsAccountPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsAccountView dictionary={dictionary} />
}