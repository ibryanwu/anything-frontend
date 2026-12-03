'use client'

import type { ChildrenType } from '@core/types'

import ChatAuthListener from '@/components/chat/ChatAuthListener'
import ChatSessionRenewBannerHost from '@/components/chat/ChatSessionRenewBannerHost'

export default function MobileShell({ children }: ChildrenType) {
  return (
    <div className='mx-auto flex h-dvh max-h-dvh min-h-0 w-full max-w-[480px] flex-col overflow-hidden bg-backgroundPaper'>
      <ChatAuthListener />
      <ChatSessionRenewBannerHost />
      <main className='flex min-h-0 flex-1 flex-col overflow-hidden'>{children}</main>
    </div>
  )
}