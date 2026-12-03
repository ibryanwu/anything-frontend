import type { Metadata } from 'next'

import ChatHomeView from '@/views/mobile/ChatHomeView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '消息',
  description: '私密聊天会话列表'
}

export default async function ChatPage(props: { params: Promise<{ lang: Locale }> }) {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <ChatHomeView dictionary={dictionary} />
    </div>
  )
}