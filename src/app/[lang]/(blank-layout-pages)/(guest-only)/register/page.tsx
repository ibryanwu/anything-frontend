import type { Metadata } from 'next'

import Register from '@views/Register'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '注册'
}

const RegisterPage = async (props: { params: Promise<{ lang: Locale }> }) => {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return <Register dictionary={dictionary} />
}

export default RegisterPage