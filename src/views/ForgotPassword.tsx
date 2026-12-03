'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import Button from '@mui/material/Button'

import type { Locale } from '@configs/i18n'
import { getLocalizedUrl } from '@/utils/i18n'
import client from '@/rest/client'

type Dict = {
  auth: { forgotPassword: string; email: string; login: string }
}

export default function ForgotPassword({ dictionary }: { dictionary: Dict }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const { lang } = useParams<{ lang: Locale }>()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await client.auth.postEmailForForgotPsw({ email })
    setSent(true)
  }

  return (
    <div className='flex min-bs-[100dvh] flex-col px-6 py-10' style={{ paddingTop: 'max(2.5rem, env(safe-area-inset-top))' }}>
      <Typography variant='h5' className='mb-6 font-semibold'>
        {dictionary.auth.forgotPassword}
      </Typography>
      {sent ? (
        <Typography variant='body2'>如果该邮箱已注册，你会收到重置邮件。</Typography>
      ) : (
        <form className='flex flex-col gap-4' onSubmit={onSubmit}>
          <TextField label={dictionary.auth.email} type='email' value={email} onChange={e => setEmail(e.target.value)} fullWidth required />
          <Button type='submit' variant='contained'>
            发送重置链接
          </Button>
        </form>
      )}
      <Link href={getLocalizedUrl('/login', lang)} className='mt-6 text-center text-primary'>
        {dictionary.auth.login}
      </Link>
    </div>
  )
}