import type React from 'react'
import type { AnyModel } from '../../../src/types'

/**
 * Stand-in for ModelTooltip in the `noTooltip` build: renders the row content
 * without the hover-card machinery, so (full - noTooltip) isolates tooltip cost.
 */
export function ModelTooltip({
  children,
}: {
  model: AnyModel
  deprecatedPast: boolean
  children: React.ReactNode
}) {
  return <>{children}</>
}
