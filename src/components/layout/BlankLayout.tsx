'use client'

import classnames from 'classnames'

import type { ChildrenType, SystemMode } from '@core/types'
import { useSettings } from '@core/hooks/useSettings'
import useLayoutInit from '@core/hooks/useLayoutInit'

type Props = ChildrenType & {
  systemMode: SystemMode
}

const BlankLayout = ({ children, systemMode }: Props) => {
  const { settings } = useSettings()

  useLayoutInit(systemMode)

  return (
    <div className={classnames('flex is-full min-bs-full flex-col bg-backgroundPaper')} data-skin={settings.skin}>
      {children}
    </div>
  )
}

export default BlankLayout