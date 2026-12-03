/** Toggle mock vs live backend without changing UI code */
export const USE_MOCK_CHAT = process.env.NEXT_PUBLIC_CHAT_USE_MOCK !== 'false'

const mainOrigin = process.env.NEXT_PUBLIC_ENDPOINT_MAIN ?? ''

export const CHAT_API_ORIGIN =
  process.env.NEXT_PUBLIC_CHAT_API_ORIGIN ?? (mainOrigin ? `${mainOrigin.replace(/\/$/, '')}/api/v1` : '/api/v1')

export const CHAT_SOCKET_ORIGIN =
  process.env.NEXT_PUBLIC_CHAT_SOCKET_ORIGIN ?? (mainOrigin ? mainOrigin.replace(/\/$/, '') : '')

/** Legacy; Socket.IO uses CHAT_SOCKET_ORIGIN + `/chat` (see socketio-chat.ts). */
export const CHAT_WS_URL =
  process.env.NEXT_PUBLIC_CHAT_WS_URL ??
  `${(process.env.NEXT_PUBLIC_ENDPOINT_MAIN ?? '').replace(/^http/, 'ws')}/chat`