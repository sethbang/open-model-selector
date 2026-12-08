'use client'

import React, {
  useState,
  useRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useId,
} from 'react'
import { createPortal } from 'react-dom'
import type { AnyModel } from '../types'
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
  children: React.ReactNode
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

/** Per-token price lines for a model that is not `text`: one line per price that is set,
 *  with the labels the text tooltip uses. Nothing when no price is set. */
function renderTokenPrices(pricing: {
  prompt?: number
  completion?: number
  cache_input?: number
  cache_write?: number
}) {
  const lines: Array<[string, number]> = []
  if (pricing.prompt != null) lines.push(['Input:', pricing.prompt])
  if (pricing.completion != null) lines.push(['Output:', pricing.completion])
  if (pricing.cache_input != null) lines.push(['Cache input:', pricing.cache_input])
  if (pricing.cache_write != null) lines.push(['Cache write:', pricing.cache_write])
  if (lines.length === 0) return null
  return (
    <div className="oms-tooltip-section">
      <div className="oms-tooltip-grid">
        {lines.map(([label, value]) => (
          <React.Fragment key={label}>
            <span className="oms-tooltip-grid-label">{label}</span>
            <span className="oms-tooltip-grid-value">{formatPrice(value)} / 1M</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  )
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
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            <span className="oms-tooltip-grid-label">Input:</span>
            <span className="oms-tooltip-grid-value">{formatPrice(model.pricing.prompt)} / 1M</span>
            <span className="oms-tooltip-grid-label">Output:</span>
            <span className="oms-tooltip-grid-value">
              {formatPrice(model.pricing.completion)} / 1M
            </span>
            {model.pricing.cache_input != null && (
              <>
                <span className="oms-tooltip-grid-label">Cache input:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.cache_input)} / 1M
                </span>
              </>
            )}
            {model.pricing.cache_write != null && (
              <>
                <span className="oms-tooltip-grid-label">Cache write:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.cache_write)} / 1M
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function renderImageContent(model: AnyModel) {
  if (model.type !== 'image') return null
  return (
    <>
      {renderContextAndProvider(model.context_length, model.provider)}
      <div className="oms-tooltip-section">
        <div className="oms-tooltip-grid">
          {model.pricing.resolutions ? (
            Object.entries(model.pricing.resolutions).map(([res, price]) => (
              <React.Fragment key={res}>
                <span className="oms-tooltip-grid-label">{res}:</span>
                <span className="oms-tooltip-grid-value">{formatFlatPrice(price)}</span>
              </React.Fragment>
            ))
          ) : (
            <>
              <span className="oms-tooltip-grid-label">Generation:</span>
              <span className="oms-tooltip-grid-value">
                {formatFlatPrice(model.pricing.generation)}
              </span>
            </>
          )}
          {model.pricing.upscale_2x != null && (
            <>
              <span className="oms-tooltip-grid-label">Upscale 2x:</span>
              <span className="oms-tooltip-grid-value">
                {formatFlatPrice(model.pricing.upscale_2x)}
              </span>
            </>
          )}
          {model.pricing.upscale_4x != null && (
            <>
              <span className="oms-tooltip-grid-label">Upscale 4x:</span>
              <span className="oms-tooltip-grid-value">
                {formatFlatPrice(model.pricing.upscale_4x)}
              </span>
            </>
          )}
        </div>
      </div>
      {renderTokenPrices(model.pricing)}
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
      <div className="oms-tooltip-section">
        <div className="oms-tooltip-grid">
          <span className="oms-tooltip-grid-label">Price:</span>
          <span className="oms-tooltip-grid-value">
            {formatFlatPrice(model.pricing.generation)}
          </span>
        </div>
      </div>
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
      {(model.pricing.input != null || model.pricing.output != null) && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            {model.pricing.input != null && (
              <>
                <span className="oms-tooltip-grid-label">Input:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.input)} / 1M
                </span>
              </>
            )}
            {model.pricing.output != null && (
              <>
                <span className="oms-tooltip-grid-label">Output:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.output)} / 1M
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function renderTtsContent(model: AnyModel) {
  if (model.type !== 'tts') return null
  return (
    <>
      {renderContextAndProvider(model.context_length, model.provider)}
      {(model.pricing.input != null || model.pricing.cache_input != null) && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            {model.pricing.input != null && (
              <>
                <span className="oms-tooltip-grid-label">Price:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.input)} / 1M
                </span>
              </>
            )}
            {model.pricing.cache_input != null && (
              <>
                <span className="oms-tooltip-grid-label">Cache input:</span>
                <span className="oms-tooltip-grid-value">
                  {formatPrice(model.pricing.cache_input)} / 1M
                </span>
              </>
            )}
          </div>
        </div>
      )}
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
      {model.pricing.per_audio_second != null && (
        <div className="oms-tooltip-section">
          <div className="oms-tooltip-grid">
            <span className="oms-tooltip-grid-label">Price:</span>
            <span className="oms-tooltip-grid-value">
              {formatAudioPrice(model.pricing.per_audio_second)}
            </span>
          </div>
        </div>
      )}
    </>
  )
}

function renderUpscaleContent(model: AnyModel) {
  if (model.type !== 'upscale') return null
  return (
    <>
      <ProviderBadge provider={model.provider} />
      <div className="oms-tooltip-section">
        <div className="oms-tooltip-grid">
          <span className="oms-tooltip-grid-label">Price:</span>
          <span className="oms-tooltip-grid-value">
            {formatFlatPrice(model.pricing.generation)}
          </span>
        </div>
      </div>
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

export function ModelTooltip({ model, deprecatedPast, children }: ModelTooltipProps) {
  const [visible, setVisible] = useState(false)
  const tooltipId = useId()
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const triggerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const portalContainer = useContext(PortalContainerContext)

  const show = useCallback(() => {
    clearTimeout(closeTimer.current)
    openTimer.current = setTimeout(() => setVisible(true), 200)
  }, [])

  const hide = useCallback(() => {
    clearTimeout(openTimer.current)
    closeTimer.current = setTimeout(() => setVisible(false), 100)
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && visible) {
        clearTimeout(openTimer.current)
        setVisible(false)
      }
    },
    [visible],
  )

  // Position the tooltip to the right of the trigger. Everything is computed
  // in viewport coordinates. Inside an ancestor with a transform (or filter,
  // contain, ...) `position: fixed` is relative to that ancestor instead of the
  // viewport, so measure where left/top 0 actually lands and subtract it.
  useIsomorphicLayoutEffect(() => {
    if (visible && triggerRef.current && contentRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const content = contentRef.current
      content.style.position = 'fixed'
      content.style.left = '0px'
      content.style.top = '0px'
      const origin = content.getBoundingClientRect()
      const offsetX = origin.left
      const offsetY = origin.top

      let x = rect.right + 5
      let y = rect.top
      // If it overflows the viewport right edge, flip to left side
      if (x + origin.width > window.innerWidth) {
        x = rect.left - origin.width - 5
      }
      // If it overflows the viewport bottom, shift up
      if (y + origin.height > window.innerHeight) {
        y = window.innerHeight - origin.height - 8
      }
      content.style.left = `${x - offsetX}px`
      content.style.top = `${y - offsetY}px`
    }
  }, [visible])

  // Hide tooltip when any ancestor scrolls (W-8 fix)
  // The tooltip uses position:fixed and is portalled out of the list, so
  // scrolling the list moves the trigger but leaves the tooltip floating.
  // Using capture:true catches scroll events from any scrollable container.
  useEffect(() => {
    if (!visible) return

    const handleScroll = () => {
      clearTimeout(openTimer.current)
      setVisible(false)
    }

    document.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('scroll', handleScroll, true)
    }
  }, [visible])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(openTimer.current)
      clearTimeout(closeTimer.current)
    }
  }, [])

  const sharedBadges = renderSharedBadges(model)

  return (
    <>
      {/*
        Tooltip trigger wrapper. The events are passive hover/focus tooltip
        reveal/dismiss handlers with no activation semantics; the inner child
        is the actual focusable/clickable element (cmdk item).
      */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={triggerRef}
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={handleKeyDown}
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
            onPointerEnter={show}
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
