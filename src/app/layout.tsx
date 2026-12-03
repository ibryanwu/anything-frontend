import type { ChildrenType } from '@core/types'

/** Passthrough root layout; localized shell lives under `app/[lang]/layout.tsx`. */
export default function RootLayout({ children }: ChildrenType) {
  return children
}