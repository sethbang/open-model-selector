'use client'

import React from 'react'

/**
 * Returns a function with a fixed identity that always calls the latest `fn`.
 * Lets memoised children receive consumer callbacks without re-rendering when
 * the parent passes a fresh inline function each render.
 *
 * The ref is updated in `useInsertionEffect`, which runs before layout effects
 * and ref attachment, so the latest closure is in place before any event
 * handler can fire. React documents that effects "don't run during server
 * rendering", so this does not warn under `renderToString`. It exists in
 * React 18 and 19.
 */
export function useStableCallback<A extends unknown[], R>(
  fn: (...args: A) => R,
): (...args: A) => R {
  const ref = React.useRef(fn)
  React.useInsertionEffect(() => {
    ref.current = fn
  })
  return React.useCallback((...args: A) => ref.current(...args), [])
}
