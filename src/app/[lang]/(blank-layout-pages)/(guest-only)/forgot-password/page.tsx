import type { Metadata } from 'next'

import ForgotPassword from '@views/ForgotPassword'
import { getDictionary } from '@/utils/getDictionary'
import type { Locale } from '@configs/i18n'

export const metadata: Metadata = {
  title: '忘记密码'
}

const ForgotPasswordPage = async (props: { params: Promise<{ lang: Locale }> }) => {
  const params = await props.params
  const dictionary = await getDictionary(params.lang)

  return <ForgotPassword dictionary={dictionary} />
}

export default ForgotPasswordPage