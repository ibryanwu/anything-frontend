import type { Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'

const HEART_BEAT_MS = 1.35

const heartBeatKeyframes = {
  '@keyframes chatHeartBeat': {
    '0%': { transform: 'scale(1)' },
    '12%': { transform: 'scale(1.24)' },
    '24%': { transform: 'scale(1)' },
    '36%': { transform: 'scale(1.14)' },
    '52%': { transform: 'scale(1)' },
    '100%': { transform: 'scale(1)' }
  }
} as const

const likedBorderKeyframes = {
  '@keyframes chatLikedBubbleBeat': {
    '0%': {
      boxShadow: '0 0 0 0 rgba(229, 57, 53, 0.0), 0 1px 3px rgba(229, 57, 53, 0.18)'
    },
    '12%': {
      boxShadow: '0 0 0 3px rgba(229, 57, 53, 0.55), 0 1px 4px rgba(229, 57, 53, 0.28)'
    },
    '24%': {
      boxShadow: '0 0 0 1px rgba(229, 57, 53, 0.35), 0 1px 3px rgba(229, 57, 53, 0.18)'
    },
    '36%': {
      boxShadow: '0 0 0 2.5px rgba(229, 57, 53, 0.48), 0 1px 4px rgba(229, 57, 53, 0.24)'
    },
    '52%': {
      boxShadow: '0 0 0 0 rgba(229, 57, 53, 0.12), 0 1px 3px rgba(229, 57, 53, 0.16)'
    },
    '100%': {
      boxShadow: '0 0 0 0 rgba(229, 57, 53, 0.0), 0 1px 3px rgba(229, 57, 53, 0.18)'
    }
  },
  '@keyframes chatLikedBubbleBeatMine': {
    '0%': {
      boxShadow: '0 0 0 0 rgba(255, 90, 107, 0.0), 0 1px 3px rgba(255, 90, 107, 0.22)'
    },
    '12%': {
      boxShadow: '0 0 0 3px rgba(255, 255, 255, 0.55), 0 0 0 5px rgba(255, 90, 107, 0.5)'
    },
    '24%': {
      boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.35), 0 0 0 2px rgba(255, 90, 107, 0.35)'
    },
    '36%': {
      boxShadow: '0 0 0 2px rgba(255, 255, 255, 0.5), 0 0 0 4px rgba(255, 90, 107, 0.45)'
    },
    '52%': {
      boxShadow: '0 0 0 0 rgba(255, 255, 255, 0.2), 0 0 0 1px rgba(255, 90, 107, 0.25)'
    },
    '100%': {
      boxShadow: '0 0 0 0 rgba(255, 90, 107, 0.0), 0 1px 3px rgba(255, 90, 107, 0.22)'
    }
  }
} as const

/** Liked heart badge on message bubble */
export function likeHeartOnBubbleSx(mine: boolean): SystemStyleObject<Theme> {
  return {
    ...heartBeatKeyframes,
    position: 'absolute',
    bottom: -10,
    [mine ? 'left' : 'right']: -10,
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: mine ? '#FF5A6B' : '#E53935',
    lineHeight: 0,
    transformOrigin: 'center center',
    animation: `chatHeartBeat ${HEART_BEAT_MS}s ease-in-out infinite`,
    willChange: 'transform',
    filter: mine
      ? 'drop-shadow(0 1.5px 3px rgba(0, 0, 0, 0.35))'
      : 'drop-shadow(0 1.5px 3px rgba(183, 28, 28, 0.45))',
    '@media (prefers-reduced-motion: reduce)': {
      animation: 'none'
    },
    '& .MuiSvgIcon-root': { fontSize: 26 }
  }
}

/** Wish candle badge on message bubble (avoids overlapping the liked heart). */
export function wishCandleOnBubbleSx(mine: boolean): SystemStyleObject<Theme> {
  return {
    position: 'absolute',
    // Sit just above the bubble corner without covering text.
    top: -6,
    [mine ? 'left' : 'right']: -44,
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 0,
    pointerEvents: 'none',
    filter: mine
      ? 'drop-shadow(0 1.5px 3px rgba(0, 0, 0, 0.35))'
      : 'drop-shadow(0 1.5px 3px rgba(183, 110, 0, 0.4))',
    '& img': { width: 60, height: 60 }
  }
}

/** Pulsing border/glow on the bubble itself when liked */
export function likedBubbleBorderSx(mine: boolean): SystemStyleObject<Theme> {
  return {
    ...likedBorderKeyframes,
    border: mine ? '1.5px solid rgba(255, 255, 255, 0.55)' : '1.5px solid rgba(229, 57, 53, 0.55)',
    animation: `${mine ? 'chatLikedBubbleBeatMine' : 'chatLikedBubbleBeat'} ${HEART_BEAT_MS}s ease-in-out infinite`,
    willChange: 'box-shadow',
    '@media (prefers-reduced-motion: reduce)': {
      animation: 'none',
      boxShadow: mine
        ? '0 0 0 2px rgba(255, 90, 107, 0.45)'
        : '0 0 0 2px rgba(229, 57, 53, 0.4)'
    }
  }
}