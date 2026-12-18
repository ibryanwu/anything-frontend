'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'

import ScreenLockKeyPad from './ScreenLockKeyPad'

type ScreenLockOverlayProps = {
  variant: 'pad' | 'unavailable' | 'restoring'
  lockReason?: string | null
  cooldownSeconds?: number
  errorMessage?: string | null
  padDisabled?: boolean
  onUnlock: (pin: string) => void | Promise<void>
  onRetrySession?: () => void
  onLogout: () => void
  onBackToList?: () => void
}

export default function ScreenLockOverlay({
  variant,
  lockReason,
  cooldownSeconds = 0,
  errorMessage,
  padDisabled,
  onUnlock,
  onRetrySession,
  onLogout,
  onBackToList
}: ScreenLockOverlayProps) {
  if (variant === 'unavailable') {
    return (
      <Box
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: 1400,
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          px: 3
        }}
      >
        <Typography variant='h6' align='center' gutterBottom>
          屏锁功能暂时不可用
        </Typography>
        <Typography variant='body2' color='text.secondary' align='center' sx={{ mb: 3 }}>
          请稍后重试
        </Typography>
        {onRetrySession ? (
          <Button variant='contained' onClick={onRetrySession}>
            重试
          </Button>
        ) : null}
        <Button variant='text' sx={{ mt: 2 }} onClick={onLogout}>
          退出登录
        </Button>
      </Box>
    )
  }

  const subtitle =
    variant === 'restoring'
      ? '正在恢复聊天…'
      : lockReason === 'manual'
        ? '手动锁定'
        : lockReason === 'pin_changed'
          ? 'PIN 已更新，请用新 PIN 解锁'
          : '请输入 2 位数字'

  return (
    <Box
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        bgcolor: 'background.paper',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'auto'
      }}
    >
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <ScreenLockKeyPad
          mode='unlock'
          title={variant === 'restoring' ? '正在解锁' : '屏锁已开启'}
          subtitle={subtitle}
          disabled={padDisabled || variant === 'restoring'}
          cooldownSeconds={cooldownSeconds}
          errorMessage={errorMessage}
          onDigitsComplete={onUnlock}
          footer={
            <>
              {onBackToList ? (
                <Button fullWidth variant='text' color='inherit' onClick={onBackToList}>
                  返回会话列表
                </Button>
              ) : null}
              <Button fullWidth variant='text' color='inherit' onClick={onLogout}>
                退出登录
              </Button>
            </>
          }
        />
      </Box>
    </Box>
  )
}