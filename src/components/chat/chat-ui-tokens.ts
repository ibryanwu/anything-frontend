/** Shared chat UI tokens (spacing, radii) — uses theme palette via sx callbacks where needed */

/** Chat message area wallpaper (public/) */
export const CHAT_BG_IMAGE = '/images/chat-bg.png'

/** White overlay on wallpaper — higher = paler pattern */
export const CHAT_BG_WASH_OPACITY = 0.62

/** Wallpaper on the viewport-sized message pane (not the scrollable content). */
export const chatMessagesAreaBgSx = {
  bgcolor: 'var(--chat-bg)',
  backgroundImage: `linear-gradient(rgba(255, 255, 255, ${CHAT_BG_WASH_OPACITY}), rgba(255, 255, 255, ${CHAT_BG_WASH_OPACITY})), url(${CHAT_BG_IMAGE})`,
  backgroundSize: 'cover, cover',
  backgroundRepeat: 'no-repeat, no-repeat',
  backgroundPosition: 'center center, center center'
} as const

export const messageListShellSx = {
  flex: '1 1 0',
  minHeight: 0,
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  ...chatMessagesAreaBgSx
} as const

export const messageListScrollSx = {
  flex: 1,
  minHeight: 0,
  overflowY: 'auto',
  WebkitOverflowScrolling: 'touch',
  py: 1,
  bgcolor: 'transparent'
} as const

/** Matches `MobileShell` max width — bottom drawers align to chat column. */
export const CHAT_SHELL_MAX_WIDTH = 480

export const chatBottomDrawerChromeSx = {
  borderTopLeftRadius: 20,
  borderTopRightRadius: 20,
  mx: 'auto',
  maxWidth: CHAT_SHELL_MAX_WIDTH,
  width: '100%',
  pb: 'env(safe-area-inset-bottom)'
} as const

export const CHAT_UI = {
  bubbleRadius: 18,
  bubbleRadiusTail: 6,
  bubblePadX: 14,
  bubblePadY: 10,
  bubbleMaxWidth: '75%',
  bubbleFontSize: 15,
  bubbleLineHeight: 1.5,
  avatarSize: 38,
  emojiInlineSize: 24,
  rowPx: 12,
  rowGap: 8,
  groupGap: 16,
  intraGroupGap: 6,
  metaFontSize: 11,
  navTitleFontSize: 16,
  actionMenuWidth: 296,
  inputRadius: 18,
  pinnedBarHeight: 40,
  touchMin: 44,
  motionMs: 160,
  emojiPickerPanelMaxWidth: 400,
  emojiPickerScrollMaxHeight: '52vh',
  emojiPickerGridColumns: 10,
  emojiPickerGridColumnsMobile: 8,
  emojiPickerCellSize: 48,
  emojiPickerIconSize: 36
} as const