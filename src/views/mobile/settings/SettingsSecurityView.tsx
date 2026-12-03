'use client'

import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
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

import SettingsSubpageShell from '@/components/mobile/SettingsSubpageShell'
import { useLoginHistory } from '@/hooks/chat/use-chat-queries'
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

  return (
    <SettingsSubpageShell title={s.security}>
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
    </SettingsSubpageShell>
  )
}
