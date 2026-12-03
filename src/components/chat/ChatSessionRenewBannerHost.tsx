'use client'

import ChatSessionRenewBanner from '@/components/chat/ChatSessionRenewBanner'

const DEFAULT_LABELS = {
  sessionExpiringSoon: '聊天会话将在约 {minutes} 分钟后到期',
  renewSession: '续期',
  renewSessionSuccess: '会话已续期',
  renewSessionFailed: '续期失败，请重新登录'
}

export default function ChatSessionRenewBannerHost({
  labels = DEFAULT_LABELS,
  errorDict
}: {
  labels?: typeof DEFAULT_LABELS
  errorDict?: Record<string, string>
}) {
  return <ChatSessionRenewBanner labels={labels} errorDict={errorDict} />
}