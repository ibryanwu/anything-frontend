'use client'

// React Imports
import { useEffect } from 'react'

// Hook Imports
import { useCookie } from 'react-use'

// Type Imports
import { useColorScheme } from '@mui/material'

import { useSettings } from '@core/hooks/useSettings'

const useLayoutInit = (_colorSchemeFallback: 'light' | 'dark') => {
  // Hooks
  const { settings } = useSettings()
  const { setMode } = useColorScheme()
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [_, updateCookieColorPref] = useCookie('colorPref')

  useEffect(() => {
    if (settings.mode === 'system') {
      updateCookieColorPref('light')
      setMode('light')
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.mode])

  // This hook does not return anything as it is only used to initialize color preference cookie and settings context on first load
}

export default useLayoutInit
