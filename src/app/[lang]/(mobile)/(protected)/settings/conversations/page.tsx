import SettingsConversationsView from '@/views/mobile/settings/SettingsConversationsView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export default async function SettingsConversationsPage(props: { params: Promise<{ lang: Locale }> }) {
  const dictionary = await getDictionary((await props.params).lang)

  return <SettingsConversationsView dictionary={dictionary} />
}