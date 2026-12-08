'use client'

import * as React from 'react'

/**
 * The element that portaled content (the popover and the row tooltips)
 * renders into. `null` means `document.body`. `ModelSelector` provides it from
 * its `portalContainer` prop; `ModelTooltip` reads it so a tooltip follows the
 * popover without a prop on every row.
 *
 * @internal Not exported from the package entry point.
 */
export const PortalContainerContext = React.createContext<HTMLElement | null>(null)
