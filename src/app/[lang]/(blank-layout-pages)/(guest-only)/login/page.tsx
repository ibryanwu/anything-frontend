import type { Metadata } from 'next'

import Login from '@views/Login'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '登录',
  description: '登录私密聊天'
}

const LoginPage = async (props: { params: Promise<{ lang: Locale }> }) => {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return <Login dictionary={dictionary} />
}

export default LoginPage