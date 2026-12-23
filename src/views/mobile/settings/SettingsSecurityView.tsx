'use client'

import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useAtomValue } from 'jotai'
import { toast } from 'react-toastify'

import ScreenLockKeyPad from '@/components/chat/screen-lock/ScreenLockKeyPad'
import { useScreenLock } from '@/components/chat/screen-lock/screen-lock-context'
import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { chatErrorMessage } from '@/lib/chat/error-messages'
import { useLoginHistory } from '@/hooks/chat/use-chat-queries'
import { ChatV1HttpError } from '@/services/chat'
import { useChangePassword } from '@/rest/auth'
import { permissionsAtomS } from '@/stores/atom'
import { hasApiPermission } from '@/utils/public'
import type zhDict from '@/data/dictionaries/zh.json'

type Dictionary = typeof zhDict

const CHANGE_PASSWORD_PERMISSION = 'api.auth.change-password'

function errorMessage(err: unknown, fallback: string): string {
  const response = (err as { response?: { data?: { message?: string | string[]; msg?: string } } })
    ?.response?.data
  const message = response?.message ?? response?.msg
  if (Array.isArray(message)) return message.join('；') || fallback
  if (typeof message === 'string' && message.trim()) return message
  if (err instanceof Error && err.message) return err.message

  return fallback
}

function PasswordField({
  label,
  value,
  onChange,
  error,
  helperText,
  autoComplete
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: boolean
  helperText?: string
  autoComplete: string
}) {
  const [shown, setShown] = useState(false)

  return (
    <TextField
      label={label}
      type={shown ? 'text' : 'password'}
      value={value}
      onChange={e => onChange(e.target.value)}
      fullWidth
      error={error}
      helperText={helperText}
      autoComplete={autoComplete}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position='end'>
              <IconButton
                onClick={() => setShown(v => !v)}
                edge='end'
                aria-label='切换密码可见'
              >
                <i className={shown ? 'ri-eye-off-line' : 'ri-eye-line'} />
              </IconButton>
            </InputAdornment>
          )
        }
      }}
    />
  )
}

export default function SettingsSecurityView({ dictionary }: { dictionary: Dictionary }) {
  const s = dictionary.settings
  const { data: loginHistory } = useLoginHistory()
  const changePassword = useChangePassword()
  const permissions = useAtomValue(permissionsAtomS)
  const canChangePassword = hasApiPermission(CHANGE_PASSWORD_PERMISSION, permissions)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [pinDialogOpen, setPinDialogOpen] = useState(false)
  const [pinDialogMode, setPinDialogMode] = useState<'setup' | 'change'>('setup')
  const [pinStep, setPinStep] = useState<'password' | 'setup' | 'confirm'>('password')
  const [accountPassword, setAccountPassword] = useState('')
  const [pendingPin, setPendingPin] = useState<string | null>(null)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinSubmitting, setPinSubmitting] = useState(false)
  const [lockPending, setLockPending] = useState(false)

  const { screenLock, setScreenPin, lockNow } = useScreenLock()

  const validationError = useMemo(() => {
    if (!oldPassword && !newPassword && !confirmPassword) return null
    if (newPassword && newPassword.length < 6) return s.passwordMinLength
    if (newPassword && oldPassword && newPassword === oldPassword) return s.passwordSameAsOld
    if (confirmPassword && newPassword !== confirmPassword) return s.passwordMismatch

    return null
  }, [
    confirmPassword,
    newPassword,
    oldPassword,
    s.passwordMinLength,
    s.passwordMismatch,
    s.passwordSameAsOld
  ])

  const canSubmit =
    canChangePassword &&
    oldPassword.length > 0 &&
    newPassword.length >= 6 &&
    newPassword !== oldPassword &&
    newPassword === confirmPassword &&
    !changePassword.isPending

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setFormError(null)
    try {
      await changePassword.mutateAsync({ oldPassword, newPassword })
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success(s.changePasswordSuccess)
    } catch (err) {
      const message = errorMessage(err, s.changePasswordFailed)
      setFormError(message)
      toast.error(message)
    }
  }

  const featureDisabled = screenLock?.disabledReason === 'FEATURE_DISABLED'
  const pinConfigured = screenLock?.pinConfigured ?? false
  const idleSeconds = screenLock?.idleSeconds

  const resetPinDialog = () => {
    setPinStep('password')
    setAccountPassword('')
    setPendingPin(null)
    setPinError(null)
    setPinSubmitting(false)
  }

  const openPinDialog = (mode: 'setup' | 'change') => {
    setPinDialogMode(mode)
    resetPinDialog()
    setPinDialogOpen(true)
  }

  const closePinDialog = () => {
    setPinDialogOpen(false)
    resetPinDialog()
  }

  const onSetupPinComplete = (pin: string) => {
    setPinError(null)
    setPendingPin(pin)
    setPinStep('confirm')
  }

  const onConfirmPinComplete = async (pin: string) => {
    if (!pendingPin || pin !== pendingPin) {
      setPinError(s.screenLockPinMismatch)
      setPendingPin(null)
      setPinStep('setup')

      return
    }

    setPinError(null)
    setPinSubmitting(true)
    try {
      await setScreenPin({ password: accountPassword, pin })
      closePinDialog()
      toast.success(s.screenLockSetSuccess)
    } catch (err) {
      const code = err instanceof ChatV1HttpError ? err.code : 'UNKNOWN'
      const message = chatErrorMessage(code)
      setPinError(message)
      toast.error(message || s.screenLockSetFailed)
      if (code === 'INVALID_CREDENTIALS') {
        setPendingPin(null)
        setPinStep('password')
      } else {
        setPendingPin(null)
        setPinStep('setup')
      }
    } finally {
      setPinSubmitting(false)
    }
  }

  const onLockNow = async () => {
    setLockPending(true)
    try {
      await lockNow()
    } finally {
      setLockPending(false)
    }
  }

  return (
    <SettingsSubpageShell title={s.security}>
      {!featureDisabled ? (
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography variant='subtitle1' className='mb-1 font-semibold'>
            {s.screenLockPin}
          </Typography>
          {idleSeconds ? (
            <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
              {s.screenLockDesc.replace('{seconds}', String(idleSeconds))}
            </Typography>
          ) : null}
          <Typography variant='body2' sx={{ mb: 2 }}>
            {pinConfigured
              ? idleSeconds
                ? `${s.screenLockEnabled} · ${s.screenLockIdleTemplate.replace('{seconds}', String(idleSeconds))}`
                : s.screenLockEnabled
              : `${s.screenLockNotSet}`}
          </Typography>
          <Typography variant='caption' color='text.secondary' display='block' sx={{ mb: 2 }}>
            {s.screenLockPinHint}
          </Typography>
          <Box className='flex flex-col gap-2'>
            {!pinConfigured ? (
              <Button variant='outlined' onClick={() => openPinDialog('setup')}>
                {s.screenLockSetPin}
              </Button>
            ) : (
              <>
                <Button variant='outlined' onClick={() => openPinDialog('change')}>
                  {s.screenLockChangePin}
                </Button>
                <Button variant='outlined' color='inherit' disabled={lockPending} onClick={() => void onLockNow()}>
                  {s.screenLockNow}
                </Button>
              </>
            )}
          </Box>
        </Box>
      ) : (
        <Box sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography variant='body2' color='text.secondary'>
            {s.screenLockFeatureDisabled}
          </Typography>
        </Box>
      )}

      <Divider sx={{ my: 1 }} />

      {canChangePassword ? (
        <Box component='form' onSubmit={e => void onSubmit(e)} sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography variant='subtitle1' className='mb-3 font-semibold'>
            {s.changePassword}
          </Typography>
          <Box className='flex flex-col gap-3'>
            <PasswordField
              label={s.oldPassword}
              value={oldPassword}
              onChange={setOldPassword}
              autoComplete='current-password'
            />
            <PasswordField
              label={s.newPassword}
              value={newPassword}
              onChange={setNewPassword}
              error={Boolean(validationError && newPassword)}
              helperText={
                validationError === s.passwordMinLength || validationError === s.passwordSameAsOld
                  ? validationError
                  : undefined
              }
              autoComplete='new-password'
            />
            <PasswordField
              label={s.confirmPassword}
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={Boolean(validationError === s.passwordMismatch)}
              helperText={validationError === s.passwordMismatch ? validationError : undefined}
              autoComplete='new-password'
            />
            {formError ? (
              <Typography variant='body2' color='error'>
                {formError}
              </Typography>
            ) : null}
            <Button type='submit' variant='contained' disabled={!canSubmit}>
              {s.changePasswordSubmit}
            </Button>
          </Box>
        </Box>
      ) : null}

      <Divider sx={{ my: 1 }} />

      <Typography variant='subtitle2' color='text.secondary' sx={{ px: 2, pt: 1 }}>
        {s.loginHistory}
      </Typography>
      <List>
        {loginHistory?.items?.length ? (
          loginHistory.items.map(item => (
            <ListItem key={item.id}>
              <ListItemText
                primary={new Date(item.createdAt).toLocaleString('zh-CN')}
                secondary={item.ip ?? '—'}
              />
            </ListItem>
          ))
        ) : (
          <ListItem>
            <ListItemText secondary='—' />
          </ListItem>
        )}
      </List>

      <Dialog open={pinDialogOpen} onClose={closePinDialog} fullScreen>
        {pinStep === 'password' ? (
          <Box sx={{ px: 2, py: 3, width: '100%', maxWidth: 360, mx: 'auto' }}>
            <Typography variant='h6' align='center' fontWeight={600}>
              {pinDialogMode === 'change' ? s.screenLockChangePinTitle : s.screenLockPinTitle}
            </Typography>
            <Typography variant='body2' color='text.secondary' align='center' sx={{ mt: 1, mb: 3 }}>
              {s.screenLockPinHint}
            </Typography>
            <PasswordField
              label={s.screenLockAccountPassword}
              value={accountPassword}
              onChange={value => {
                setAccountPassword(value)
                if (pinError) setPinError(null)
              }}
              error={Boolean(pinError)}
              helperText={pinError ?? undefined}
              autoComplete='current-password'
            />
            <Box className='flex flex-col gap-2' sx={{ mt: 3 }}>
              <Button
                fullWidth
                variant='contained'
                disabled={!accountPassword.trim()}
                onClick={() => {
                  setPinError(null)
                  setPinStep('setup')
                }}
              >
                {s.screenLockPasswordContinue}
              </Button>
              <Button fullWidth variant='text' onClick={closePinDialog}>
                取消
              </Button>
            </Box>
          </Box>
        ) : (
          <ScreenLockKeyPad
            mode={pinStep === 'confirm' ? 'confirm' : 'setup'}
            title={
              pinStep === 'confirm'
                ? s.screenLockConfirmPinTitle
                : pinDialogMode === 'change'
                  ? s.screenLockChangePinTitle
                  : s.screenLockPinTitle
            }
            subtitle={pinStep === 'confirm' ? undefined : s.screenLockPinHint}
            disabled={pinSubmitting}
            errorMessage={pinError}
            onDigitsComplete={pinStep === 'confirm' ? onConfirmPinComplete : onSetupPinComplete}
            footer={
              <Button fullWidth variant='text' disabled={pinSubmitting} onClick={closePinDialog}>
                取消
              </Button>
            }
          />
        )}
      </Dialog>
    </SettingsSubpageShell>
  )
}
