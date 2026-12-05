'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Typography from '@mui/material/Typography'
import TextField from '@mui/material/TextField'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Button from '@mui/material/Button'
import { useQuery } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { valibotResolver } from '@hookform/resolvers/valibot'
import { object, minLength, string, email, pipe, nonEmpty } from 'valibot'
import type { SubmitHandler } from 'react-hook-form'
import type { InferInput } from 'valibot'

import { APP_VERSION } from '../../config/config'
import type { Locale } from '@configs/i18n'
import themeConfig from '@configs/themeConfig'
import { getLocalizedUrl } from '@/utils/i18n'
import { getLastLoginEmail } from '@/lib/auth/last-login-email'
import { useLogin } from '@/rest/auth'
import client from '@/rest/client'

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
    emailPlaceholder?: string
    passwordPlaceholder?: string
    welcomeBack?: string
    loggingIn: string
  }
}

const ACCENT = '#8B7EC8'
const ACCENT_DEEP = '#6E8FD6'

type CardLeaf = {
  top?: number
  left?: number
  right?: number
  bottom?: number
  size: number
  rotate: number
  z: number
}

/** Small leaf-2 accents stacked on the login card corners. */
const CARD_LEAVES: CardLeaf[] = [
  { top: -16, left: -14, size: 38, rotate: -22, z: 2 },
  { top: -8, left: 6, size: 28, rotate: 18, z: 1 },
  { top: 10, left: -18, size: 30, rotate: -58, z: 1 },
  { top: -14, right: -10, size: 32, rotate: 42, z: 2 },
  { top: 4, right: -16, size: 26, rotate: 78, z: 1 },
  { bottom: -14, right: -12, size: 36, rotate: 148, z: 2 },
  { bottom: -6, right: 10, size: 28, rotate: 112, z: 1 },
  { bottom: 12, right: -18, size: 24, rotate: 168, z: 1 },
  { bottom: -12, left: -10, size: 30, rotate: -132, z: 2 },
  { bottom: 8, left: -16, size: 24, rotate: -98, z: 1 }
]

const fieldSx = {
  '& .MuiOutlinedInput-root': {
    borderRadius: '14px',
    backgroundColor: 'rgba(248, 246, 252, 0.95)',
    '& fieldset': {
      borderColor: 'rgba(140, 130, 170, 0.22)'
    },
    '&:hover fieldset': {
      borderColor: 'rgba(140, 130, 170, 0.38)'
    },
    '&.Mui-focused fieldset': {
      borderColor: 'rgba(139, 126, 200, 0.55)',
      borderWidth: 1
    },
    '&.Mui-error fieldset': {
      borderColor: 'rgba(211, 47, 47, 0.5)'
    }
  },
  '& .MuiOutlinedInput-input': {
    py: 1.5
  }
} as const

export default function Login({ dictionary }: { dictionary: Dict }) {
  const [isPasswordShown, setIsPasswordShown] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const { mutateAsync: signIn, isPending } = useLogin()
  const { data: backendVersion } = useQuery({
    queryKey: ['backend-version'],
    queryFn: () => client.auth.getBackendV(),
    staleTime: Infinity,
    retry: 1
  })
  const router = useRouter()
  const { lang } = useParams<{ lang: Locale }>()
  const searchParams = useSearchParams()
  const redirectTo = searchParams.get('redirectTo')

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors }
  } = useForm<FormData>({
    resolver: valibotResolver(schema),
    defaultValues: { email: '', password: '' }
  })

  useEffect(() => {
    const saved = getLastLoginEmail()
    if (saved) {
      reset({ email: saved, password: '' })
    }
  }, [reset])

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
      className='flex min-bs-[100dvh] w-full flex-col items-center bg-[#fbf5f5] bg-[url(/images/bg/tree.jpg)] bg-[length:100%_auto] bg-bottom bg-no-repeat px-6 py-10 sm:bg-[length:400px_auto]'
      style={{
        paddingTop: 'max(4.5rem, calc(env(safe-area-inset-top) + 3rem))'
      }}
    >
      <div className='mb-5 flex flex-col items-center text-center'>
        <img
          src='/images/bg/leaf-1.png'
          alt=''
          aria-hidden
          className='mb-3 size-14 select-none object-contain'
        />
        <Typography
          component='h1'
          sx={{
            fontSize: '1.75rem',
            fontWeight: 700,
            letterSpacing: '0.02em',
            color: '#3D3A45',
            lineHeight: 1.25
          }}
        >
          {dictionary.auth.welcomeBack ?? '欢迎回来'}
        </Typography>
      </div>

      <div className='login-card-breathe relative is-full max-is-[390px]'>
        {CARD_LEAVES.map((leaf, i) => (
          <img
            key={i}
            src='/images/bg/leaf-2.png'
            alt=''
            aria-hidden
            className='pointer-events-none absolute select-none object-contain'
            style={{
              top: leaf.top,
              left: leaf.left,
              right: leaf.right,
              bottom: leaf.bottom,
              width: leaf.size,
              height: leaf.size,
              zIndex: leaf.z,
              transform: `rotate(${leaf.rotate}deg)`
            }}
          />
        ))}

        <form
          className='login-card-breathe-surface relative flex flex-col gap-4 rounded-[28px] px-5 py-6'
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            border: '1px solid rgba(255, 255, 255, 0.8)'
          }}
        >
          <div className='flex flex-col gap-1.5'>
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#5A5666', pl: 0.25 }}>
              {dictionary.auth.email}
            </Typography>
            <Controller
              name='email'
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  type='email'
                  fullWidth
                  autoFocus
                  placeholder={dictionary.auth.emailPlaceholder ?? '请输入邮箱'}
                  error={Boolean(errors.email)}
                  helperText={errors.email?.message}
                  sx={fieldSx}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position='start'>
                          <i className='ri-mail-line' style={{ color: 'rgba(90, 86, 102, 0.55)', fontSize: 18 }} />
                        </InputAdornment>
                      )
                    }
                  }}
                />
              )}
            />
          </div>

          <div className='flex flex-col gap-1.5'>
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#5A5666', pl: 0.25 }}>
              {dictionary.auth.password}
            </Typography>
            <Controller
              name='password'
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  type={isPasswordShown ? 'text' : 'password'}
                  fullWidth
                  placeholder={dictionary.auth.passwordPlaceholder ?? '请输入密码'}
                  error={Boolean(errors.password)}
                  helperText={errors.password?.message}
                  sx={fieldSx}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position='start'>
                          <i className='ri-lock-2-line' style={{ color: 'rgba(90, 86, 102, 0.55)', fontSize: 18 }} />
                        </InputAdornment>
                      ),
                      endAdornment: (
                        <InputAdornment position='end'>
                          <IconButton
                            onClick={() => setIsPasswordShown(v => !v)}
                            edge='end'
                            aria-label='切换密码可见'
                            size='small'
                          >
                            <i className={isPasswordShown ? 'ri-eye-off-line' : 'ri-eye-line'} />
                          </IconButton>
                        </InputAdornment>
                      )
                    }
                  }}
                />
              )}
            />
          </div>

          {errorText ? (
            <Typography variant='body2' color='error'>
              {errorText}
            </Typography>
          ) : null}

          <Button
            type='submit'
            size='large'
            disabled={isPending}
            fullWidth
            sx={{
              mt: 0.5,
              py: 1.35,
              borderRadius: '999px',
              fontWeight: 700,
              fontSize: 16,
              color: '#fff',
              textTransform: 'none',
              background: `linear-gradient(90deg, ${ACCENT} 0%, ${ACCENT_DEEP} 100%)`,
              boxShadow: '0 10px 24px rgba(110, 143, 214, 0.35)',
              '&:hover': {
                background: `linear-gradient(90deg, #7E70BE 0%, #5F82CB 100%)`,
                boxShadow: '0 12px 28px rgba(110, 143, 214, 0.42)'
              },
              '&.Mui-disabled': {
                color: 'rgba(255,255,255,0.8)',
                background: `linear-gradient(90deg, ${ACCENT} 0%, ${ACCENT_DEEP} 100%)`,
                opacity: 0.7
              }
            }}
          >
            {isPending ? dictionary.auth.loggingIn : dictionary.auth.login}
          </Button>
        </form>
      </div>

      <Typography
        component='p'
        sx={{
          mt: 'auto',
          pt: 4,
          fontSize: 11,
          color: 'rgba(90, 86, 102, 0.45)',
          letterSpacing: '0.02em',
          textAlign: 'center'
        }}
      >
        前端 {APP_VERSION}
        {backendVersion?.version ? ` · 后端 ${backendVersion.version}` : ''}
      </Typography>
    </div>
  )
}
