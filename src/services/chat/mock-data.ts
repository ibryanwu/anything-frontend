
import type {
  ConversationLastMessage,
  ConversationListItem,
  MessageComment,
  MessageStatusDefinition,
  TimelineDay,
  TimelineMessage
} from './types'

const now = Date.now()
const ME_PARTICIPANT = 'participant-me'
const PEER_PARTICIPANT = 'participant-peer'

export const MOCK_STATUS_DEFINITIONS: MessageStatusDefinition[] = [
  { code: 'IMPORTANT', label: '重要', tone: 'error', sortOrder: 1 },
  { code: 'WARNING', label: '注意', tone: 'warning', sortOrder: 2 },
  { code: 'QUESTION', label: '疑问', tone: 'info', sortOrder: 3 },
  { code: 'TODO', label: '待办', tone: 'default', sortOrder: 4 },
  { code: 'WISH', label: '许愿', tone: 'info', sortOrder: 5 }
]

function lastPreviewFromMessage(m: TimelineMessage): ConversationLastMessage {
  return {
    id: m.id,
    timelineSeq: m.timelineSeq,
    originType: m.originType,
    bodyPreview: m.bodyRaw.replace(/\s+/g, ' ').trim().slice(0, 120),
    sentAt: m.sentAt,
    sender: m.sender
  }
}

export const MOCK_CONVERSATIONS: ConversationListItem[] = [
  {
    id: 'conv-1',
    title: '小王',
    lastMessage: null,
    lastMessageAt: new Date(now - 3600_000).toISOString(),
    unreadCount: 2,
    sourceTimezone: 'Asia/Shanghai',
    conversationType: 'chat',
    recentMonthMessageCount: 12
  },
  {
    id: 'conv-2',
    title: '项目群',
    lastMessage: null,
    lastMessageAt: new Date(now - 86_400_000).toISOString(),
    unreadCount: 0,
    sourceTimezone: 'Asia/Shanghai',
    conversationType: 'post',
    recentMonthMessageCount: 48
  }
]

function textSeg(body: string) {
  return [{ type: 'text' as const, raw: body, text: body }]
}

function peerMsg(
  id: string,
  _convId: string,
  seq: number,
  body: string,
  createdMs: number,
  opts?: { originType?: TimelineMessage['originType'] } & Partial<TimelineMessage['annotations']>
): TimelineMessage {
  const d = new Date(createdMs)
  const dateKey = d.toISOString().slice(0, 10)
  const { originType = 'IMPORT', ...ann } = opts ?? {}

  return {
    id,
    timelineSeq: String(seq),
    sender: {
      participantId: PEER_PARTICIPANT,
      displayName: '小王',
      avatarUrl: null,
      isSelf: false
    },
    sentAt: d.toISOString(),
    sentAtLocal: d.toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }),
    timePrecision: 'MINUTE',
    dateKey,
    bodyRaw: body,
    segments: textSeg(body),
    originType,
    orderingWarnings: [],
    sourceCount: 1,
    annotations: {
      pinned: false,
      pinnedAt: null,
      liked: false,
      favorited: false,
      statuses: [],
      commentCount: 0,
      ...ann
    }
  }
}

function selfMsg(
  id: string,
  _convId: string,
  seq: number,
  body: string,
  createdMs: number,
  opts?: Partial<TimelineMessage['annotations']>
): TimelineMessage {
  const d = new Date(createdMs)
  const dateKey = d.toISOString().slice(0, 10)

  return {
    id,
    timelineSeq: String(seq),
    sender: {
      participantId: ME_PARTICIPANT,
      displayName: '我',
      avatarUrl: null,
      isSelf: true
    },
    sentAt: d.toISOString(),
    sentAtLocal: d.toLocaleString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }),
    timePrecision: 'SECOND',
    dateKey,
    bodyRaw: body,
    segments: textSeg(body),
    originType: 'LIVE',
    orderingWarnings: [],
    sourceCount: 1,
    annotations: {
      pinned: false,
      pinnedAt: null,
      liked: false,
      favorited: false,
      statuses: [],
      commentCount: 0,
      ...opts
    }
  }
}

const day1 = now - 2 * 86400_000
const day2 = now - 86400_000
const day3 = now - 3600_000

const conv1Messages: TimelineMessage[] = [
  peerMsg('m1', 'conv-1', 1, '在吗？', day1 + 3600_000),
  selfMsg('m2', 'conv-1', 2, '在的，怎么了？', day1 + 3700_000),
  peerMsg('m3', 'conv-1', 3, '昨天聊得怎么样？', day2 + 5000_000),
  selfMsg('m4', 'conv-1', 4, '还行，挺顺利的', day2 + 5200_000),
  {
    ...peerMsg('m5', 'conv-1', 5, '我也是[抓狂]', day3, { commentCount: 1, statuses: ['IMPORTANT'] }),
    bodyRaw: '我也是[抓狂]',
    emojiDictionaryVersion: 'v1',
    segments: [
      { type: 'text', raw: '我也是', text: '我也是' },
      {
        type: 'emoji',
        raw: '[抓狂]',
        emojiKey: 'source-zhuakuang',
        label: '抓狂',
        assetUrl: null
      }
    ]
  },
  peerMsg('m5b', 'conv-1', 6, '今晚见？', day3 + 30_000, { originType: 'LIVE' }),
  peerMsg('m5c', 'conv-1', 7, '记得带资料', day3 + 45_000, { originType: 'LIVE' })
]

MOCK_CONVERSATIONS[0].lastMessage = lastPreviewFromMessage(conv1Messages[conv1Messages.length - 1]!)
MOCK_CONVERSATIONS[0].lastSentAt = conv1Messages[conv1Messages.length - 1]!.sentAt

export const MOCK_MESSAGES: Record<string, TimelineMessage[]> = {
  'conv-1': conv1Messages,
  'conv-2': [peerMsg('m6', 'conv-2', 1, '文档已更新', day2, { favorited: true })]
}

MOCK_CONVERSATIONS[1].lastMessage = lastPreviewFromMessage(MOCK_MESSAGES['conv-2']![0]!)

export const MOCK_TIMELINE_DAYS: Record<string, TimelineDay[]> = {
  'conv-1': [
    { dateKey: new Date(day1).toISOString().slice(0, 10), messageCount: 2 },
    { dateKey: new Date(day2).toISOString().slice(0, 10), messageCount: 2 },
    { dateKey: new Date(day3).toISOString().slice(0, 10), messageCount: 3 }
  ],
  'conv-2': [{ dateKey: new Date(day2).toISOString().slice(0, 10), messageCount: 1 }]
}

export const MOCK_COMMENTS: Record<string, MessageComment[]> = {
  m5: [
    {
      id: 'c1',
      messageId: 'm5',
      authorUserId: 'user-me',
      authorDisplayName: '我',
      body: '记得带资料',
      createdAt: new Date(day3 + 60_000).toISOString()
    }
  ]
}

export const MOCK_MEMBER_PARTICIPANT_ID = ME_PARTICIPANT