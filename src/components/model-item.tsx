'use client'

import React from 'react'
import type { AnyModel } from '../types'
import {
  formatContextLength,
  formatFlatPrice,
  formatAudioPrice,
  formatDuration,
} from '../utils/format'
import { cn, formatDeprecationDate } from '../utils/helpers'
import { ModelTooltip } from './model-tooltip'
import { Check, Star, Eye, Brain, Code, Volume2, AlertTriangle } from './icons'

/**
 * The attributes every option carries: role, id and state for assistive tech,
 * the `data-oms-*` styling hooks.
 */
export function optionAttributes(
  id: string,
  value: string,
  active: boolean,
  posinset: number,
  setsize: number,
) {
  return {
    id,
    role: 'option',
    'aria-selected': active,
    'aria-posinset': posinset,
    'aria-setsize': setsize,
    'aria-disabled': false,
    'data-oms-item': '',
    'data-oms-value': value,
    'data-selected': active,
  } as const
}

interface ModelItemProps {
  model: AnyModel
  /** DOM id of the option (see `list-ids.ts`). */
  optionId: string
  /** Position in the group's matching rows, from 1, and their number. */
  posinset: number
  setsize: number
  /** Whether this is the list's active row (`aria-selected`). */
  isActive: boolean
  /** Whether this model is the current `value` (check mark, and ", current" in its name). */
  isSelected: boolean
  /** Whether the deprecation date is past by the selector's clock. Ignored without a date. */
  deprecatedPast: boolean
  /**
   * Nonzero while this row is active and the keyboard drives the list, passed
   * to its tooltip (each new value restarts the delay). 0 or absent otherwise.
   */
  keyboardOpen?: number
  onSelect: (value: string) => void
  /** Makes the row active on pointer move. */
  onActivate: (value: string) => void
  onToggleFavorite: (id: string) => void
}

/**
 * Custom comparator for React.memo. Avoids unnecessary re-renders when model
 * objects are recreated via spread (e.g. `{ ...m, is_favorite: true }`) during
 * favorite toggles. Compares each model field by value when it is a plain object or array,
 * and by reference otherwise (`Map`, `Set`, `Date`, class instances).
 * @internal Exported for unit testing only.
 */
export function areModelItemPropsEqual(prev: ModelItemProps, next: ModelItemProps): boolean {
  if (prev.isSelected !== next.isSelected) return false
  if (prev.isActive !== next.isActive) return false
  if (prev.keyboardOpen !== next.keyboardOpen) return false
  if (prev.optionId !== next.optionId) return false
  if (prev.posinset !== next.posinset || prev.setsize !== next.setsize) return false
  if (prev.onActivate !== next.onActivate) return false
  if (prev.deprecatedPast !== next.deprecatedPast) return false
  if (prev.onSelect !== next.onSelect) return false
  if (prev.onToggleFavorite !== next.onToggleFavorite) return false

  // Fast path: same object reference means all model fields match
  if (prev.model === next.model) return true

  // Model reference changed. The row and its tooltip read many fields (prices,
  // capabilities, constraints, voices, flags), so every own key counts: a
  // refetch that changes any of them must update the row. Spread copies of an
  // unchanged model still compare equal.
  const a = prev.model as unknown as Record<string, unknown>
  const b = next.model as unknown as Record<string, unknown>
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((key) => {
    // Same count is not same keys: {k: undefined} must not match {j: 5}.
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false
    const x = a[key]
    const y = b[key]
    if (x === y) return true
    // Plain objects (prototype Object.prototype or null) and arrays compare by value; a Map,
    // Set, Date or class instance compares by reference.
    if (
      ![x, y].every(
        (v) =>
          Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(Object(v))),
      )
    )
      return false
    try {
      return JSON.stringify(x) === JSON.stringify(y)
    } catch {
      return false // cyclic: only the same reference counts, and that was true above
    }
  })
}

/**
 * Spoken separator (MIGRATION.md#option-names): a comma at the end of each part
 * of an option's name or tooltip that another part follows. `.oms-sep` keeps it
 * inline at zero size, so nothing shows and a screen reader reads it right after
 * the part. (An `.oms-sr-only` comma would read " ,": browsers put a space before
 * its box.) Browsers read a space between the parts' boxes; for jsdom, a space
 * text node goes between the parts, which flex and grid layout do not render.
 * In a tooltip, CSS renders only the separators that some part follows.
 */
export const SEP = <span className="oms-sep">,</span>

/** `SEP`, the spoken separator, when another part of the name follows. */
const sepIf = (more: unknown) => (more ? SEP : null)

type MetaPart = [
  key: string,
  text: React.ReactNode,
  dot?: boolean,
  className?: string,
  icon?: React.ReactNode,
]

/** A capability pill: an icon, named for screen readers. */
const pill = (key: string, name: string, icon: React.ReactNode): MetaPart => [
  key,
  name,
  false,
  'oms-pill oms-pill-' + key,
  icon,
]

/** @internal The row's second line, or null when it has none. */
export function renderInlineMeta(model: AnyModel): React.ReactNode {
  const parts: MetaPart[] = []
  // The provider is shown when known; '' means unknown.
  if (model.provider) parts.push(['prov', model.provider, false, 'oms-truncate'])

  if (model.type === 'text' || model.type === 'rerank') {
    if (model.context_length != null && model.context_length > 0)
      parts.push(['ctx', formatContextLength(model.context_length), true])
    const caps = model.capabilities
    if (caps?.supportsVision) parts.push(pill('vision', 'Vision', <Eye className="oms-icon" />))
    if (caps?.supportsReasoning)
      parts.push(pill('reasoning', 'Reasoning', <Brain className="oms-icon" />))
    if (caps?.optimizedForCode) parts.push(pill('code', 'Code', <Code className="oms-icon" />))
  } else if (model.type === 'image') {
    if (model.context_length != null && model.context_length > 0)
      parts.push(['ctx', formatContextLength(model.context_length), true])
    if (model.pricing.generation != null)
      parts.push(['price', formatFlatPrice(model.pricing.generation), true])
  } else if (model.type === 'video') {
    if (model.constraints?.durations && model.constraints.durations.length > 0)
      parts.push(['dur', formatDuration(model.constraints.durations), true])
    if (model.constraints?.audio)
      parts.push(pill('audio', 'Audio', <Volume2 className="oms-icon" />))
  } else if (model.type === 'inpaint' || model.type === 'upscale') {
    if (model.pricing.generation != null)
      parts.push(['price', formatFlatPrice(model.pricing.generation), true])
  } else if (model.type === 'tts') {
    if (model.context_length != null && model.context_length > 0)
      parts.push(['ctx', formatContextLength(model.context_length), true])
    if (model.voices && model.voices.length > 0)
      parts.push(['voices', `${model.voices.length} voices`, true])
  } else if (model.type === 'asr') {
    if (model.pricing.per_audio_second != null)
      parts.push(['price', formatAudioPrice(model.pricing.per_audio_second), true])
  }

  // Each part ends with a spoken separator when another follows, and a space
  // goes between parts (see SEP). The "•" is drawn by CSS between parts, and
  // never first; a screen reader skips it.
  return parts.length > 0 ? (
    <div className="oms-item-meta">
      {parts.map(([key, text, dot, className, icon], i) => {
        const spoken = (
          <>
            {text}
            {sepIf(i < parts.length - 1)}
          </>
        )
        return (
          <React.Fragment key={key}>
            {' '}
            {dot && i > 0 && <span className="oms-item-meta-separator" aria-hidden="true" />}
            <span className={className}>
              {icon}
              {icon ? <span className="oms-sr-only">{spoken}</span> : spoken}
            </span>
          </React.Fragment>
        )
      })}
    </div>
  ) : null
}

export const ModelItem = React.memo(function ModelItem({
  model,
  optionId,
  posinset,
  setsize,
  isActive,
  isSelected,
  deprecatedPast: flaggedPast,
  keyboardOpen,
  onSelect,
  onActivate,
  onToggleFavorite,
}: ModelItemProps) {
  // The selector decides past or future with its own clock; the row only reads the flag.
  const deprecatedPast = !!model.deprecation && flaggedPast
  const deprecatingFuture = !!model.deprecation && !deprecatedPast

  const itemClass = cn(deprecatedPast && 'oms-deprecated', deprecatingFuture && 'oms-deprecating')
  const meta = renderInlineMeta(model)

  return (
    // The role is in optionAttributes. Keys are handled on the search input
    // (aria-activedescendant), so the option itself takes no key events.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      {...optionAttributes(optionId, model.id, isActive, posinset, setsize)}
      // Named by the row's left part only: from content, browsers would add the
      // star's label ("Add <name> to favorites") to every option's name.
      aria-labelledby={optionId + '-l'}
      onPointerMove={() => onActivate(model.id)}
      onClick={() => onSelect(model.id)}
      className={itemClass || undefined}
    >
      <div className="oms-item-content">
        <div id={optionId + '-l'} className="oms-item-left">
          <Check className="oms-icon" style={{ opacity: isSelected ? 1 : 0 }} />

          <ModelTooltip model={model} deprecatedPast={deprecatedPast} keyboardOpen={keyboardOpen}>
            <span className="oms-item-name">
              {/* Wrap the model name so the text truncates with ellipsis
                  instead of clipping the badge next to it. Each part ends with
                  a spoken separator when another follows (see SEP). */}
              <span className="oms-item-name-text">
                {model.name}
                {sepIf(model.type !== 'text' || model.deprecation || isSelected || meta)}
              </span>
              {model.type !== 'text' && (
                <>
                  {' '}
                  <span className="oms-badge-type">
                    {model.type}
                    {sepIf(model.deprecation || isSelected || meta)}
                  </span>
                </>
              )}
              {model.deprecation && ' '}
              {model.deprecation && (
                <span className="oms-deprecation-badge">
                  <AlertTriangle className="oms-icon" />
                  <span className="oms-sr-only">
                    {deprecatedPast
                      ? 'Deprecated'
                      : `Deprecating ${formatDeprecationDate(model.deprecation.date)}`}
                    {sepIf(isSelected || meta)}
                  </span>
                </span>
              )}
            </span>
            {/* The current value, for screen readers (aria-selected is the active row). */}
            {isSelected && (
              <>
                {' '}
                <span className="oms-sr-only">
                  current
                  {sepIf(meta)}
                </span>
              </>
            )}
            {meta}
          </ModelTooltip>
        </div>

        <button
          type="button"
          aria-label={
            model.is_favorite
              ? `Remove ${model.name} from favorites`
              : `Add ${model.name} to favorites`
          }
          className="oms-star-btn"
          // One Tab stop in the list: the active row's star.
          tabIndex={isActive ? 0 : -1}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation()
            }
          }}
          onClick={(e) => {
            e.stopPropagation()
            onToggleFavorite(model.id)
          }}
        >
          <Star className={cn('oms-icon', model.is_favorite ? 'oms-star-filled' : 'oms-muted')} />
        </button>
      </div>
    </div>
  )
}, areModelItemPropsEqual)
