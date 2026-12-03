import { CHAT_C } from '@/components/chat/chat-color-vars'

export type AnnotationTagKey = 'pin' | 'like' | 'fav' | 'comments' | 'status'

export function annotationTagStyle(key: AnnotationTagKey, statusTone?: string): { bg: string; fg: string } {
  if (key === 'pin') return { bg: CHAT_C.primarySoft, fg: CHAT_C.primaryText }
  if (key === 'like') return { bg: CHAT_C.tagLikeBg, fg: CHAT_C.tagLikeFg }
  if (key === 'fav') return { bg: CHAT_C.tagFavBg, fg: CHAT_C.tagFavFg }
  if (key === 'comments') return { bg: CHAT_C.tagNeutralBg, fg: CHAT_C.textSecondary }

  if (statusTone === 'warning') return { bg: CHAT_C.warningSoft, fg: CHAT_C.warning }
  if (statusTone === 'info') return { bg: CHAT_C.infoSoft, fg: CHAT_C.info }
  if (statusTone === 'error') return { bg: CHAT_C.primarySoft, fg: CHAT_C.primaryText }

  return { bg: CHAT_C.successSoft, fg: CHAT_C.success }
}

export function statusMenuStyle(
  tone?: string,
  active?: boolean,
  variant?: 'default' | 'actionMenu'
): {
  border: string
  bg: string
  fg: string
  dot: string
} {
  const base = annotationTagStyle('status', tone)

  if (variant === 'actionMenu') {
    return {
      border: active ? 'rgba(255, 255, 255, 0.55)' : CHAT_C.actionMenuBorder,
      bg: active ? CHAT_C.actionMenuActiveBg : 'transparent',
      fg: CHAT_C.actionMenuFg,
      dot: base.fg
    }
  }

  return {
    border: active ? CHAT_C.primary : CHAT_C.border,
    bg: active ? CHAT_C.primarySoft : 'transparent',
    fg: active ? CHAT_C.primaryText : CHAT_C.text,
    dot: base.fg
  }
}