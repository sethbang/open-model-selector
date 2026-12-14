'use client'

import React, { useState, useRef, useContext, useEffect, useLayoutEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import type { AnyModel, ImagePricing, TextPricing } from '../types'
import {
  formatPrice,
  formatContextLength,
  formatFlatPrice,
  formatAudioPrice,
  formatDuration,
  formatResolutions,
  formatAspectRatios,
} from '../utils/format'
import { formatDeprecationDate } from '../utils/helpers'
import { PortalContainerContext } from './portal-context'
import {
  AlertTriangle,
  Lock,
  EyeOff,
  Zap,
  CircleX,
  Eye,
  Brain,
  Code,
  Wrench,
  Search,
  Volume2,
} from './icons'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

interface ModelTooltipProps {
  model: AnyModel
  /** Whether the deprecation date is past by the selector's clock. */
  deprecatedPast: boolean
  /**
   * Nonzero while keyboard navigation rests on this row (its option is
   * active): the tooltip shows after 500 ms, and describes the option while
   * shown. Each new value restarts the delay; 0 hides it at once unless the
   * pointer is on the row.
   */
  keyboardOpen?: number
  children: React.ReactNode
}

/**
 * At most one tooltip is visible, by construction: `shown` is the setter of
 * the one that may be, every show claims it first (hiding the previous
 * holder), and every hide releases it. `keyed` is `shown` when the keyboard
 * holds it: a hover cannot claim it then (the keyboard keeps the list until
 * the pointer moves), and a pointer leave does not close it. `hovered` is the
 * row whose trigger the pointer is on; when the pointer takes over, the
 * keyboard's tooltip stays only on that row. Only triggers set it, and they
 * stay mounted under the pointer, so it never names a hidden tooltip's
 * content.
 */
let shown: Setter
let keyed: Setter
let hovered: Setter

type Setter = ((v: boolean) => void) | undefined

/** Hides `set`'s tooltip and releases the slot and the keyboard's claim. */
function release(set: Setter) {
  if (keyed === set) keyed = undefined
  if (shown === set) shown = undefined
  set?.(false)
}

/** Shows `set`'s tooltip, first hiding the holder if another. */
function claim(set: (v: boolean) => void, key?: boolean) {
  if (shown !== set) release(shown)
  shown = set
  if (key) keyed = set
  set(true)
}

function renderDeprecationWarning(model: AnyModel, past: boolean) {
  if (!model.deprecation) return null
  return (
    <div className="oms-deprecation-badge">
      <AlertTriangle className="oms-icon" /> {past ? 'Deprecated' : 'Deprecating'}{' '}
      {formatDeprecationDate(model.deprecation.date)}
    </div>
  )
}

function renderSharedBadges(model: AnyModel) {
  const pills: React.ReactNode[] = []
  if (model.privacy === 'private') {
    pills.push(
      <span key="priv" className="oms-pill oms-pill-private">
        <Lock className="oms-icon" /> Private
      </span>,
    )
  } else if (model.privacy === 'anonymized') {
    pills.push(
      <span key="anon" className="oms-pill oms-pill-anonymized">
        <EyeOff className="oms-icon" /> Anonymized
      </span>,
    )
  }
  if (model.betaModel) {
    pills.push(
      <span key="beta" className="oms-pill oms-pill-beta">
        <Zap className="oms-icon" /> Beta
      </span>,
    )
  }
  if (model.offline) {
    pills.push(
      <span key="offline" className="oms-offline-indicator">
        <CircleX className="oms-icon" /> Offline
      </span>,
    )
  }
  return pills.length > 0 ? pills : null
}

/** The provider badge, or nothing when the provider is unknown (''). */
function ProviderBadge({ provider }: { provider: string }) {
  return provider ? <span className="oms-badge oms-badge-outline">{provider}</span> : null
}

/** The context pill next to the provider badge, or the provider badge alone when the
 *  model has no context length. */
function renderContextAndProvider(contextLength: number | undefined, provider: string) {
  if (contextLength == null || contextLength <= 0) return <ProviderBadge provider={provider} />
  return (
    <div className="oms-flex-row oms-gap-2 oms-flex-wrap">
      <span className="oms-badge oms-badge-secondary">
        {formatContextLength(contextLength)} Context
      </span>
      <ProviderBadge provider={provider} />
    </div>
  )
}

type PriceLine = [label: string, value: string]

/** A price grid: one label and formatted value per line. Nothing when there are no lines. */
function PriceLines({ lines }: { lines: PriceLine[] }) {
  if (lines.length === 0) return null
  return (
    <div className="oms-tooltip-section">
      <div className="oms-tooltip-grid">
        {lines.map(([label, value]) => (
          <React.Fragment key={label}>
            <span className="oms-tooltip-grid-label">{label}</span>
            <span className="oms-tooltip-grid-value">{value}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

const perMillion = (value: number | undefined) => `${formatPrice(value)} / 1M`

/** One line per price that is set, formatted with `format`. */
function setPriceLines(
  entries: Array<[label: string, value: number | undefined]>,
  format: (value: number) => string,
): PriceLine[] {
  return entries.flatMap(([label, value]) => (value != null ? [[label, format(value)]] : []))
}

/** Per-token price lines, one per price that is set. */
function tokenPriceLines(pricing: TextPricing): PriceLine[] {
  return setPriceLines(
    [
      ['Input:', pricing.prompt],
      ['Output:', pricing.completion],
      ['Cache input:', pricing.cache_input],
      ['Cache write:', pricing.cache_write],
    ],
    perMillion,
  )
}

/** Flat per-image price lines: one per resolution, else the generation price when set,
 *  then the upscale prices. */
function imagePriceLines(pricing: ImagePricing): PriceLine[] {
  const lines: PriceLine[] = pricing.resolutions
    ? Object.entries(pricing.resolutions).map(([res, price]) => [`${res}:`, formatFlatPrice(price)])
    : pricing.generation != null
      ? [['Generation:', formatFlatPrice(pricing.generation)]]
      : []
  if (pricing.upscale_2x != null) lines.push(['Upscale 2x:', formatFlatPrice(pricing.upscale_2x)])
  if (pricing.upscale_4x != null) lines.push(['Upscale 4x:', formatFlatPrice(pricing.upscale_4x)])
  return lines
}

function renderTextContent(model: AnyModel) {
  if (model.type !== 'text' && model.type !== 'rerank') return null
  const caps = model.capabilities
  const hasContext = model.context_length != null && model.context_length > 0
  const capPills: React.ReactNode[] = []
  if (caps?.supportsVision)
    capPills.push(
      <span key="vis" className="oms-pill oms-pill-vision">
        <Eye className="oms-icon" /> Vision
      </span>,
    )
  if (caps?.supportsReasoning)
    capPills.push(
      <span key="reas" className="oms-pill oms-pill-reasoning">
        <Brain className="oms-icon" /> Reasoning
      </span>,
    )
  if (caps?.optimizedForCode)
    capPills.push(
      <span key="code" className="oms-pill oms-pill-code">
        <Code className="oms-icon" /> Code
      </span>,
    )
  if (caps?.supportsFunctionCalling)
    capPills.push(
      <span key="func" className="oms-pill oms-pill-functions">
        <Wrench className="oms-icon" /> Functions
      </span>,
    )

  return (
    <>
      {model.description && <p className="oms-text-xs oms-muted">{model.description}</p>}
      {capPills.length > 0 && <div className="oms-tooltip-pills">{capPills}</div>}
      {(hasContext || model.provider) && (
        <div className="oms-flex-row oms-gap-2 oms-flex-wrap">
          {hasContext && (
            <span className="oms-badge oms-badge-secondary">
              {formatContextLength(model.context_length ?? 0)} Context
            </span>
          )}
          <ProviderBadge provider={model.provider} />
        </div>
      )}
      {model.pricing && (
        // Input and Output are always listed; a missing one shows an em dash.
        <PriceLines
          lines={[
            ['Input:', perMillion(model.pricing.prompt)],
            ['Output:', perMillion(model.pricing.completion)],
            ...setPriceLines(
              [
                ['Cache input:', model.pricing.cache_input],
                ['Cache write:', model.pricing.cache_write],
              ],
              perMillion,
            ),
          ]}
        />
      )}
    </>
  )
}

function renderImageContent(model: AnyModel) {
  if (model.type !== 'image') return null
  return (
    <>
      {renderContextAndProvider(model.context_length, model.provider)}
      <PriceLines lines={imagePriceLines(model.pricing)} />
      <PriceLines lines={tokenPriceLines(model.pricing)} />
      {model.constraints && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            {model.constraints.steps && (
              <>
                <span className="oms-tooltip-grid-label">Steps:</span>
                <span className="oms-tooltip-grid-value">
                  1–{model.constraints.steps.max} (default {model.constraints.steps.default})
                </span>
              </>
            )}
            {model.constraints.aspectRatios && model.constraints.aspectRatios.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Aspects:</span>
                <span className="oms-tooltip-grid-value">
                  {formatAspectRatios(model.constraints.aspectRatios)}
                </span>
              </>
            )}
            {model.constraints.resolutions && model.constraints.resolutions.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Resolutions:</span>
                <span className="oms-tooltip-grid-value">
                  {formatResolutions(model.constraints.resolutions)}
                </span>
              </>
            )}
          </div>
        </div>
      )}
      {model.supportsWebSearch && (
        <div className="oms-tooltip-pills">
          <span className="oms-pill oms-pill-web-search">
            <Search className="oms-icon" /> Web Search
          </span>
        </div>
      )}
    </>
  )
}

function renderVideoContent(model: AnyModel) {
  if (model.type !== 'video') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      {model.constraints && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            {model.constraints.durations && model.constraints.durations.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Duration:</span>
                <span className="oms-tooltip-grid-value">
                  {formatDuration(model.constraints.durations)}
                </span>
              </>
            )}
            {model.constraints.resolutions && model.constraints.resolutions.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Resolutions:</span>
                <span className="oms-tooltip-grid-value">
                  {formatResolutions(model.constraints.resolutions)}
                </span>
              </>
            )}
            {model.constraints.aspect_ratios && model.constraints.aspect_ratios.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Aspects:</span>
                <span className="oms-tooltip-grid-value">
                  {formatAspectRatios(model.constraints.aspect_ratios)}
                </span>
              </>
            )}
          </div>
          {model.constraints.audio && (
            <div className="oms-tooltip-pills">
              <span className="oms-pill oms-pill-audio">
                <Volume2 className="oms-icon" /> Audio
              </span>
            </div>
          )}
        </div>
      )}
      {model.model_sets && model.model_sets.length > 0 && (
        <div className="oms-tooltip-pills">
          {model.model_sets.map((s) => (
            <span key={s} className="oms-pill">
              {s}
            </span>
          ))}
        </div>
      )}
    </>
  )
}

function renderInpaintContent(model: AnyModel) {
  if (model.type !== 'inpaint') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      <PriceLines lines={[['Price:', formatFlatPrice(model.pricing.generation)]]} />
      {model.constraints && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            {model.constraints.aspectRatios && model.constraints.aspectRatios.length > 0 && (
              <>
                <span className="oms-tooltip-grid-label">Aspects:</span>
                <span className="oms-tooltip-grid-value">
                  {formatAspectRatios(model.constraints.aspectRatios)}
                </span>
              </>
            )}
            {model.constraints.combineImages && (
              <>
                <span className="oms-tooltip-grid-label">Combine:</span>
                <span className="oms-tooltip-grid-value">Yes</span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function renderEmbeddingContent(model: AnyModel) {
  if (model.type !== 'embedding') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      <PriceLines
        lines={setPriceLines(
          [
            ['Input:', model.pricing.input],
            ['Output:', model.pricing.output],
          ],
          perMillion,
        )}
      />
    </>
  )
}

function renderTtsContent(model: AnyModel) {
  if (model.type !== 'tts') return null
  return (
    <>
      {renderContextAndProvider(model.context_length, model.provider)}
      <PriceLines
        lines={setPriceLines(
          [
            ['Price:', model.pricing.input],
            ['Cache input:', model.pricing.cache_input],
          ],
          perMillion,
        )}
      />
      {model.voices && model.voices.length > 0 && (
        <div className="oms-tooltip-section">
          <span className="oms-text-xxs oms-muted">
            {model.voices.length} voice{model.voices.length !== 1 ? 's' : ''} available
          </span>
        </div>
      )}
    </>
  )
}

function renderAsrContent(model: AnyModel) {
  if (model.type !== 'asr') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      <PriceLines
        lines={setPriceLines([['Price:', model.pricing.per_audio_second]], formatAudioPrice)}
      />
    </>
  )
}

function renderUpscaleContent(model: AnyModel) {
  if (model.type !== 'upscale') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      <PriceLines lines={[['Price:', formatFlatPrice(model.pricing.generation)]]} />
    </>
  )
}

function renderTooltipContent(model: AnyModel) {
  switch (model.type) {
    case 'text':
    case 'rerank':
      return renderTextContent(model)
    case 'image':
      return renderImageContent(model)
    case 'video':
      return renderVideoContent(model)
    case 'inpaint':
      return renderInpaintContent(model)
    case 'embedding':
      return renderEmbeddingContent(model)
    case 'tts':
      return renderTtsContent(model)
    case 'asr':
      return renderAsrContent(model)
    case 'upscale':
      return renderUpscaleContent(model)
    default:
      return null
  }
}

const set = (value: string | undefined) => !!value && value !== 'none'

/** Whether `style` makes its element the containing block of `position: fixed` descendants. */
function containsFixed(style: CSSStyleDeclaration) {
  return (
    set(style.transform) ||
    set(style.perspective) ||
    set(style.filter) ||
    // Tailwind v4's translate-*, rotate-* and scale-* set these individual properties.
    set(style.translate) ||
    set(style.rotate) ||
    set(style.scale) ||
    set(style.backdropFilter) ||
    /\b(paint|layout|strict|content)\b/.test(style.contain || '') ||
    /\b(transform|perspective|filter|translate|rotate|scale|backdrop-filter)\b/.test(
      style.willChange || '',
    )
  )
}

/** Whether `style` clips its element's overflow. */
function clipsOverflow(style: CSSStyleDeclaration) {
  return (
    (!!style.overflowX && style.overflowX !== 'visible') ||
    (!!style.overflowY && style.overflowY !== 'visible')
  )
}

/**
 * The viewport rect a tooltip portalled into `container` stays inside.
 *
 * A `position: fixed` tooltip is clipped only by an element that clips its
 * overflow and is the tooltip's containing block or an ancestor of it; an
 * element with `overflow` inside the containing block, or any element when the
 * containing block is the viewport, does not clip it. So the bounds are the
 * viewport, narrowed to the nearest clipping element at or above the nearest
 * element (from `container` up) that is a containing block for fixed
 * descendants. With no such element, or no container (`document.body`), the
 * viewport.
 */
function clippingBounds(container: HTMLElement | null) {
  const bounds = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
  let containingBlockFound = false
  for (
    let el = container;
    el && el !== document.body && el !== document.documentElement;
    el = el.parentElement
  ) {
    const style = getComputedStyle(el)
    containingBlockFound ||= containsFixed(style)
    if (containingBlockFound && clipsOverflow(style)) {
      const clip = el.getBoundingClientRect()
      bounds.left = Math.max(bounds.left, clip.left)
      bounds.top = Math.max(bounds.top, clip.top)
      bounds.right = Math.min(bounds.right, clip.right)
      bounds.bottom = Math.min(bounds.bottom, clip.bottom)
      break
    }
  }
  return bounds
}

export function ModelTooltip({ model, deprecatedPast, keyboardOpen, children }: ModelTooltipProps) {
  const [visible, setVisible] = useState(false)
  const tooltipId = useId()
  // The pending hover open or close: each cancels the other.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const triggerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const portalContainer = useContext(PortalContainerContext)

  // The pointer enters the row. The keyboard's tooltip keeps the list against
  // a hover until the pointer moves.
  const show = () => {
    hovered = setVisible
    clearTimeout(timer.current)
    timer.current = setTimeout(() => keyed || claim(setVisible), 200)
  }

  // Moving from the row onto its tooltip cancels the close, so it stays; the
  // keyboard's tooltip does not close on a leave.
  const hide = () => {
    hovered = undefined
    clearTimeout(timer.current)
    timer.current = setTimeout(() => keyed === setVisible || release(setVisible), 100)
  }

  // Position the tooltip to the right of the trigger, inside `clippingBounds`.
  // Everything is computed in viewport coordinates. Inside an ancestor with a
  // transform (or filter, contain, ...) `position: fixed` is relative to that
  // ancestor instead of the viewport, so measure where left/top 0 actually
  // lands and subtract it.
  useIsomorphicLayoutEffect(() => {
    // Both refs are set while visible: the trigger always renders, and the
    // content renders in the same commit as `visible`.
    if (visible) {
      const trigger = triggerRef.current!
      const rect = trigger.getBoundingClientRect()
      const content = contentRef.current!
      content.style.position = 'fixed'
      content.style.left = '0px'
      content.style.top = '0px'
      const origin = content.getBoundingClientRect()
      const offsetX = origin.left
      const offsetY = origin.top
      const bounds = clippingBounds(portalContainer)

      let x = rect.right + 5
      let y = rect.top
      // If it overflows the right edge, flip to the left side
      if (x + origin.width > bounds.right) {
        x = rect.left - origin.width - 5
      }
      // If it overflows the bottom, shift up
      if (y + origin.height > bounds.bottom) {
        y = bounds.bottom - origin.height - 8
      }
      // Never above the top edge, even when the tooltip is taller than the bounds.
      // x is not clamped: pinning a flipped tooltip to the left edge would put it
      // over its own row, where it takes the pointer and blocks clicks.
      y = Math.max(y, bounds.top)
      content.style.left = `${x - offsetX}px`
      content.style.top = `${y - offsetY}px`
      // Shown for the keyboard, it describes the option, which is what the
      // input's aria-activedescendant names.
      const option = trigger.closest('[role="option"]')
      if (keyboardOpen) option?.setAttribute('aria-describedby', tooltipId)
      return () => option?.removeAttribute('aria-describedby')
    }
  }, [visible, portalContainer, keyboardOpen, tooltipId])

  useEffect(() => {
    if (keyboardOpen) {
      const delay = setTimeout(() => claim(setVisible, true), 500)
      return () => {
        clearTimeout(delay)
        // Only if still the keyboard's (a no-op update can still cost a
        // commit). On the row the pointer entered, the pointer keeps it.
        if (keyed === setVisible) {
          if (hovered === setVisible) keyed = undefined
          else release(setVisible)
        }
      }
    }
  }, [keyboardOpen])

  // Hide tooltip when any ancestor scrolls (W-8 fix)
  // The tooltip uses position:fixed and is portalled out of the list, so
  // scrolling the list moves the trigger but leaves the tooltip floating.
  // Using capture:true catches scroll events from any scrollable container.
  useEffect(() => {
    if (visible) {
      const handleScroll = () => {
        clearTimeout(timer.current)
        release(setVisible)
      }
      document.addEventListener('scroll', handleScroll, true)
      return () => document.removeEventListener('scroll', handleScroll, true)
    }
  }, [visible])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(timer.current)
      release(setVisible)
    }
  }, [])

  const sharedBadges = renderSharedBadges(model)

  return (
    <>
      {/*
        Tooltip trigger wrapper. The events are passive hover reveal/dismiss
        handlers with no activation semantics. Nothing inside it takes focus:
        the keyboard path is `keyboardOpen` (focus stays on the search input).
      */}
      <div
        ref={triggerRef}
        onPointerEnter={show}
        onPointerLeave={hide}
        aria-describedby={visible ? tooltipId : undefined}
        className="oms-tooltip-trigger"
      >
        {children}
      </div>
      {visible &&
        createPortal(
          <div
            ref={contentRef}
            id={tooltipId}
            role="tooltip"
            className="oms-hover-content"
            // Entering the tooltip only cancels the close: a keyboard tooltip
            // that appears under a resting pointer stays the keyboard's.
            onPointerEnter={() => clearTimeout(timer.current)}
            onPointerLeave={hide}
          >
            <div className="oms-flex-col oms-gap-2">
              <h4 className="oms-tooltip-title">{model.name}</h4>
              {renderDeprecationWarning(model, deprecatedPast)}
              {sharedBadges && <div className="oms-tooltip-pills">{sharedBadges}</div>}
              {renderTooltipContent(model)}
            </div>
          </div>,
          portalContainer ?? document.body,
        )}
    </>
  )
}
