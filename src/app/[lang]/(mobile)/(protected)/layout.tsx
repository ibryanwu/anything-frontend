import type { ChildrenType } from '@core/types'
import type { Locale } from '@configs/i18n'

import AuthGuard from '@/hocs/AuthGuard'
import Providers from '@components/Providers'
import MobileShell from '@/components/mobile/MobileShell'
import { i18n } from '@configs/i18n'

const ProtectedMobileLayout = async (props: ChildrenType & { params: Promise<{ lang: Locale }> }) => {
  const params = await props.params
  const { children } = props
  const direction = i18n.langDirection[params.lang]

  return (
    <Providers direction={direction}>
      <AuthGuard locale={params.lang}>
        <MobileShell>{children}</MobileShell>
      </AuthGuard>
    </Providers>
  )
}

export default ProtectedMobileLayout