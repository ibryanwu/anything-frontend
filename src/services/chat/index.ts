import { USE_MOCK_CHAT } from './config'
import { mockChatV1Api } from './mock-api'
import { mockChatSocket } from './mock-socket'
import { chatV1HttpApi } from './v1-http-api'
import { socketIoChat } from './socketio-chat'

export type * from './types'

export const chatApi = USE_MOCK_CHAT ? mockChatV1Api : chatV1HttpApi
export const chatSocket = USE_MOCK_CHAT ? mockChatSocket : socketIoChat

export { USE_MOCK_CHAT }
export { createIdempotencyKey } from './v1-client'
export {
  ChatV1HttpError,
  getUsableChatBearer,
  isChatTokenExpired,
  onChatAuthExpired,
  onChatUnavailable,
  onSessionLocked,
  onScreenLockSynced,
  onScreenLockUnavailable,
  resetChatAuthExpiredFlag,
  takeChatForceLogoutCode
} from './v1-client'
export {
  endChatSession,
  initChatSessionLifecycle,
  recordChatUserActivity,
  registerChatLogoutNavigate,
  registerChatSessionQueryClient,
  renewChatSessionManual,
  setChatSessionLocalExpiry,
  shouldShowRenewBanner,
  stopChatSessionLifecycle
} from './chat-session'
export { shutdownChatSocket } from './socketio-chat'