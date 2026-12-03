import type { Metadata } from 'next'

import ChatRoomView from '@/views/mobile/ChatRoomView'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '聊天'
}

export default async function ChatRoomPage(props: {
  params: Promise<{ lang: Locale; conversationId: string }>
}) {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <ChatRoomView conversationId={params.conversationId} dictionary={dictionary} />
    </div>
  )
}