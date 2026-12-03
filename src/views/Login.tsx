'use client'

import { useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Button from '@mui/material/Button'
import { Controller, useForm } from 'react-hook-form'
import { valibotResolver } from '@hookform/resolvers/valibot'
import { object, minLength, string, email, pipe, nonEmpty } from 'valibot'
import type { SubmitHandler } from 'react-hook-form'
import type { InferInput } from 'valibot'

import type { Locale } from '@configs/i18n'
import themeConfig from '@configs/themeConfig'
import { getLocalizedUrl } from '@/utils/i18n'
import { useLogin } from '@/rest/auth'

type FormData = InferInput<typeof schema>

const schema = object({
  email: pipe(string(), minLength(1, '请输入邮箱'), email('请输入有效邮箱')),
  password: pipe(string(), nonEmpty('请输入密码'), minLength(5, '密码至少 5 位'))
})

type Dict = {
  auth: {
    login: string
    email: string
    password: string
    loggingIn: string
  }
}

export default function Login({ dictionary }: { dictionary: Dict }) {
  const [isPasswordShown, setIsPasswordShown] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const { mutateAsync: signIn, isPending } = useLogin()
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirectTo')

  const {
    control,
    handleSubmit,
    formState: { errors }
  } = useForm<FormData>({
    resolver: valibotResolver(schema),
    defaultValues: { email: '', password: '' }
  })

  const onSubmit: SubmitHandler<FormData> = async data => {
    setErrorText(null)
    try {
      const res = await signIn({ email: data.email, password: data.password })
      if (!res) return
      const target = redirectTo || getLocalizedUrl(themeConfig.homePageUrl, lang)
      router.replace(target)
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { msg?: string } } })?.response?.data?.msg ??
        (err as Error)?.message ??
        '登录失败'
      setErrorText(message)
    }
  }

  return (
    <div
      className='flex min-bs-[100dvh] flex-col items-center bg-[url(/images/bg/tree.jpg)] bg-auto bg-bottom bg-center bg-no-repeat px-6 py-10'
      style={{ paddingTop: 'max(7.5rem, calc(env(safe-area-inset-top) + 5rem))' }}
    >
      <form
        className='flex is-full max-is-[390px] flex-col gap-4'
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <Controller
          name='email'
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              type='email'
              label={dictionary.auth.email}
              fullWidth
              autoFocus
              error={Boolean(errors.email)}
              helperText={errors.email?.message}
            />
          )}
        />
        <Controller
          name='password'
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              type={isPasswordShown ? 'text' : 'password'}
              label={dictionary.auth.password}
              fullWidth
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position='end'>
                      <IconButton onClick={() => setIsPasswordShown(v => !v)} edge='end' aria-label='切换密码可见'>
                        <i className={isPasswordShown ? 'ri-eye-off-line' : 'ri-eye-line'} />
                      </IconButton>
                    </InputAdornment>
                  )
                }
              }}
            />
          )}
        />
        {errorText ? (
          <Typography variant='body2' color='error'>
            {errorText}
          </Typography>
        ) : null}
        <Button type='submit' variant='contained' size='large' disabled={isPending}>
          {isPending ? dictionary.auth.loggingIn : dictionary.auth.login}
        </Button>
      </form>
    </div>
  )
}