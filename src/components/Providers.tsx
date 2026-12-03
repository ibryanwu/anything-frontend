// Type Imports
import type { ChildrenType, Direction } from '@core/types'

// Context Imports
import { SettingsProvider } from '@core/contexts/settingsContext'
import ThemeProvider from '@components/theme'

// Util Imports
import { getMode, getSettingsFromCookie, getSystemMode } from '@core/utils/serverHelpers'

type Props = ChildrenType & {
  direction: Direction
}

const Providers = async (props: Props) => {
  const { children, direction } = props

  const mode = await getMode()
  const settingsCookie = await getSettingsFromCookie()
  const systemMode = await getSystemMode()

  return (
    <SettingsProvider settingsCookie={settingsCookie} mode={mode}>
      <ThemeProvider direction={direction} systemMode={systemMode}>
        {children}
      </ThemeProvider>
    </SettingsProvider>
  )
}

export default Providers