'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'

import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'
import { useRegister } from '@/rest/auth'

type Dict = {
  app: { name: string }
  auth: { register: string; email: string; password: string; hasAccount: string; login: string }
}

export default function Register({ dictionary }: { dictionary: Dict }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const { mutateAsync: register, isPending } = useRegister()
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorText(null)
    try {
      await register({ email, password })
      router.replace(getLocalizedUrl('/login', lang))
    } catch (err: unknown) {
      setErrorText((err as Error)?.message ?? '注册失败')
    }
  }

  return (
    <div className='flex min-bs-[100dvh] flex-col px-6 py-10' style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}>
      <Typography variant='h5' className='mb-6 font-semibold'>
        {dictionary.auth.register}
      </Typography>
      <form className='flex flex-col gap-4' onSubmit={onSubmit}>
        <TextField label={dictionary.auth.email} type='email' value={email} onChange={e => setEmail(e.target.value)} fullWidth required />
        <TextField
          label={dictionary.auth.password}
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={e => setPassword(e.target.value)}
          fullWidth
          required
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position='end'>
                  <IconButton onClick={() => setShowPassword(v => !v)} edge='end' aria-label='切换密码可见'>
                    <i className={showPassword ? 'ri-eye-off-line' : 'ri-eye-line'} />
                  </IconButton>
                </InputAdornment>
              )
            }
          }}
        />
        {errorText ? (
          <Typography variant='body2' color='error'>
            {errorText}
          </Typography>
        ) : null}
        <Button type='submit' variant='contained' disabled={isPending}>
          {dictionary.auth.register}
        </Button>
      </form>
      <Typography variant='body2' className='mt-6 text-center'>
        {dictionary.auth.hasAccount}{' '}
        <Link href={getLocalizedUrl('/login', lang)} className='text-primary'>
          {dictionary.auth.login}
        </Link>
      </Typography>
    </div>
  )
}