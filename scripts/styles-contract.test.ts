import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const css = readFileSync(path.join(here, '..', 'src', 'styles.css'), 'utf8')

interface Declaration {
  prop: string
  value: string
}

interface Rule {
  /** Comma-separated selector list, split and trimmed. */
  selectors: string[]
  /** The enclosing at-rule prelude (e.g. `@media (prefers-color-scheme: dark)`), or null. */
  atRule: string | null
  declarations: Declaration[]
}

/**
 * A small brace-aware walker over a plain stylesheet. It handles comments,
 * one level of at-rule nesting (`@media`, `@supports`), and skips `@keyframes`.
 * It is not a general CSS parser; it only needs to understand `src/styles.css`.
 */
function parseRules(source: string): Rule[] {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: Rule[] = []

  function walk(from: number, to: number, atRule: string | null): void {
    let i = from
    while (i < to) {
      const open = text.indexOf('{', i)
      if (open === -1 || open >= to) return
      const prelude = text.slice(i, open).trim()
      const close = matchingBrace(open)
      const body = text.slice(open + 1, close)
      if (prelude.startsWith('@keyframes')) {
        // Keyframe selectors are not element selectors.
      } else if (prelude.startsWith('@')) {
        walk(open + 1, close, prelude)
      } else {
        rules.push({
          selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')),
          atRule,
          declarations: parseDeclarations(body),
        })
      }
      i = close + 1
    }
  }

  function matchingBrace(open: number): number {
    let depth = 0
    for (let j = open; j < text.length; j++) {
      if (text[j] === '{') depth++
      else if (text[j] === '}') {
        depth--
        if (depth === 0) return j
      }
    }
    throw new Error(`unbalanced brace at offset ${open}`)
  }

  walk(0, text.length, null)
  return rules
}

function parseDeclarations(body: string): Declaration[] {
  return body
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const colon = d.indexOf(':')
      return {
        prop: d.slice(0, colon).trim(),
        value: d
          .slice(colon + 1)
          .trim()
          .replace(/\s+/g, ' '),
      }
    })
}

const DARK_MEDIA = '@media (prefers-color-scheme: dark)'
const rules = parseRules(css)

const isPublic = (prop: string) => prop.startsWith('--oms-') && !prop.startsWith('--oms-d-')
const isPrivate = (prop: string) => prop.startsWith('--oms-d-')

/** Variables declared by the rules matching `selector` exactly, in `atRule`, filtered by `pick`. */
function declaredOn(
  selector: string,
  atRule: string | null,
  pick: (prop: string) => boolean,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const rule of rules) {
    if (rule.atRule !== atRule || !rule.selectors.includes(selector)) continue
    for (const d of rule.declarations) if (pick(d.prop)) out[d.prop] = d.value
  }
  return out
}

/** Colour variable names (without the `--oms-` prefix) from the public light block. */
const colourNames = Object.keys(declaredOn('.oms-reset', null, isPublic))
  .map((p) => p.slice('--oms-'.length))
  .filter((n) => n !== 'radius')

describe('styles.css theming contract', () => {
  it('finds the public colour variables', () => {
    expect(colourNames).toContain('background')
    expect(colourNames).toContain('popover')
    expect(colourNames.length).toBeGreaterThanOrEqual(19)
  })

  it('every --oms colour variable use falls back to its --oms-d- private default', () => {
    const problems: string[] = []
    for (const rule of rules) {
      for (const d of rule.declarations) {
        for (const m of d.value.matchAll(/var\(--oms-([a-z-]+)/g)) {
          const name = m[1]!
          if (name.startsWith('d-') || name === 'popover-width') continue
          const expected =
            name === 'radius'
              ? 'var(--oms-radius, 0.5rem)'
              : `var(--oms-${name}, var(--oms-d-${name}))`
          if (!d.value.slice(m.index).startsWith(expected)) {
            problems.push(`${rule.selectors.join(', ')} { ${d.prop}: ${d.value} }`)
          }
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('private light and dark defaults equal the public .oms-reset light and dark values', () => {
    const publicLight = declaredOn('.oms-reset', null, isPublic)
    const publicDark = declaredOn('.oms-reset', DARK_MEDIA, isPublic)
    const publicDarkClass = declaredOn('.oms-reset.dark', null, isPublic)
    const strip = (vars: Record<string, string>, prefix: string) =>
      Object.fromEntries(
        Object.entries(vars)
          .filter(([k]) => k !== '--oms-radius')
          .map(([k, v]) => [k.slice(prefix.length), v]),
      )

    for (const selector of ['.oms-reset', '.oms-popover-content', '.oms-hover-content']) {
      const privateLight = declaredOn(selector, null, isPrivate)
      // OS dark mode with nothing set upstream: the private defaults switch.
      const privateDark = declaredOn(selector, DARK_MEDIA, isPrivate)
      expect(strip(privateLight, '--oms-d-'), `${selector} light`).toEqual(
        strip(publicLight, '--oms-'),
      )
      expect(strip(privateDark, '--oms-d-'), `${selector} OS dark`).toEqual(
        strip(publicDark, '--oms-'),
      )
    }
    // A `.dark` ancestor switches the portaled content's private defaults too.
    for (const selector of ['.dark .oms-popover-content', '.dark .oms-hover-content']) {
      const privateDarkClass = declaredOn(selector, null, isPrivate)
      expect(strip(privateDarkClass, '--oms-d-'), `${selector}`).toEqual(
        strip(publicDark, '--oms-'),
      )
    }
    expect(strip(publicDarkClass, '--oms-')).toEqual(strip(publicDark, '--oms-'))
  })

  it('no rule that matches portaled content declares a public --oms variable', () => {
    // Public variables are declared only on the inline root. Anything on the
    // portaled content (with or without a `.dark` ancestor) would shadow the
    // values it should inherit from its container.
    const allowed = new Set(['.oms-reset', '.oms-reset.dark', '.dark .oms-reset'])
    const problems: string[] = []
    for (const rule of rules) {
      const publicProps = rule.declarations.filter((d) => isPublic(d.prop)).map((d) => d.prop)
      if (publicProps.length === 0) continue
      for (const selector of rule.selectors) {
        if (!allowed.has(selector)) {
          problems.push(
            `${rule.atRule ?? ''} ${selector} declares ${publicProps.join(', ')}`.trim(),
          )
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('--oms-popover-width is not declared, and the width rule prefers it over the trigger width', () => {
    const declared = rules.flatMap((r) =>
      r.declarations.filter((d) => d.prop === '--oms-popover-width').map(() => r.selectors),
    )
    expect(declared).toEqual([])

    const popover = rules.filter(
      (r) =>
        r.atRule === null && r.selectors.length === 1 && r.selectors[0] === '.oms-popover-content',
    )
    const widths = popover.flatMap((r) => r.declarations.filter((d) => d.prop === 'width'))
    const minWidths = popover.flatMap((r) => r.declarations.filter((d) => d.prop === 'min-width'))
    expect(widths.map((d) => d.value)).toEqual([
      'var(--oms-popover-width, var(--radix-popover-trigger-width))',
    ])
    expect(minWidths.map((d) => d.value)).toEqual(['300px'])
  })
})

/** sRGB channels (0..1) of a space-separated HSL triplet such as `0 72.2% 47%`. */
function hslToRgb(triplet: string): [number, number, number] {
  const [h, s, l] = triplet.split(' ').map((part) => Number.parseFloat(part)) as [
    number,
    number,
    number,
  ]
  const sat = s / 100
  const light = l / 100
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [f(0), f(8), f(4)]
}

/** WCAG 2 relative luminance. */
function luminance(colour: string): number {
  const [r, g, b] = channels(colour).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** sRGB channels (0..1) of `rgb(r g b)` or a space-separated HSL triplet. */
function channels(colour: string): [number, number, number] {
  const rgb = /^rgb\((\d+) (\d+) (\d+)\)$/.exec(colour)
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255]
  return hslToRgb(colour)
}

/** WCAG 2 contrast ratio between two colours (HSL triplets or `rgb(r g b)`). */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('styles.css colour contrast', () => {
  const palettes = {
    light: declaredOn('.oms-reset', null, isPublic),
    dark: declaredOn('.dark .oms-reset', null, isPublic),
  }

  it('computes known WCAG ratios', () => {
    expect(contrast('0 0% 0%', '0 0% 100%')).toBeCloseTo(21, 5)
    expect(contrast('0 0% 100%', '0 0% 100%')).toBeCloseTo(1, 5)
  })

  const v = (mode: keyof typeof palettes, name: string) => {
    const value = palettes[mode][`--oms-${name}`]
    if (!value) throw new Error(`--oms-${name} is not declared in the ${mode} palette`)
    return value
  }
  const modes = Object.keys(palettes) as (keyof typeof palettes)[]

  it('destructive text is at least 4.5:1 on background and on the highlighted row, light and dark', () => {
    for (const mode of modes) {
      for (const bg of ['background', 'accent']) {
        expect(
          contrast(v(mode, 'destructive'), v(mode, bg)),
          `${mode} on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('muted text is at least 4.5:1 on the highlighted row, light and dark', () => {
    for (const mode of modes) {
      for (const bg of ['background', 'accent']) {
        expect(
          contrast(v(mode, 'muted-foreground'), v(mode, bg)),
          `${mode} on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('the favourite star outline is at least 3:1 on background and on the highlighted row, light and dark', () => {
    const starColour = (selector: string, atRule: string | null) =>
      rules
        .filter((r) => r.atRule === atRule && r.selectors.includes(selector))
        .flatMap((r) => r.declarations.filter((d) => d.prop === 'color').map((d) => d.value))
        .at(-1)
    const light = starColour('.oms-star-filled', null)
    expect(light).toBeDefined()
    const darkByMode = {
      light: [light],
      dark: [
        starColour('.oms-star-filled', DARK_MEDIA) ?? light,
        starColour('.dark .oms-star-filled', null) ?? light,
      ],
    }
    for (const mode of modes) {
      for (const colour of darkByMode[mode]) {
        for (const bg of ['background', 'accent']) {
          expect(
            contrast(colour!, v(mode, bg)),
            `${mode} ${colour} on ${bg}`,
          ).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })
})

describe('styles.css forced-colors support', () => {
  const FORCED = '@media (forced-colors: active)'
  const forced = rules.filter((r) => r.atRule === FORCED)
  const valueOf = (selector: string, prop: string) =>
    forced
      .filter((r) => r.selectors.includes(selector))
      .flatMap((r) => r.declarations.filter((d) => d.prop === prop).map((d) => d.value))
      .at(-1)

  it('a forced-colors block outlines the selected row and borders pills and the popover', () => {
    const selectedRow = ".oms-popover-content [data-oms-item][data-selected='true']"
    expect(valueOf(selectedRow, 'outline')).toBe('2px solid Highlight')
    expect(valueOf(selectedRow, 'outline-offset')).toBe('-2px')
    expect(valueOf('.oms-star-filled', 'fill')).toBe('CanvasText')
    for (const selector of [
      '.oms-pill',
      '.oms-badge-type',
      '.oms-popover-content',
      '.oms-hover-content',
    ]) {
      expect(valueOf(selector, 'border'), selector).toBe('1px solid CanvasText')
    }
  })

  it('every focus-visible outline turns Highlight in forced-colors mode', () => {
    const focusSelectors = rules
      .filter((r) => r.atRule === null && r.declarations.some((d) => d.prop === 'outline'))
      .flatMap((r) => r.selectors)
      .filter((s) => s.includes(':focus-visible'))
    expect(focusSelectors.length).toBeGreaterThan(0)
    for (const selector of focusSelectors) {
      expect(valueOf(selector, 'outline-color'), selector).toBe('Highlight')
    }
  })
})

describe('styles.css tooltip spacing', () => {
  const marginOf = (selector: string) =>
    rules
      .filter((r) => r.atRule === null && r.selectors.includes(selector))
      .flatMap((r) => r.declarations.filter((d) => d.prop === 'margin').map((d) => d.value))
      .at(-1)

  it('the tooltip title and description have no default margin', () => {
    // The tooltip is portaled out of `.oms-reset`, so its rules hang off
    // `.oms-hover-content`. The title (h4) and description (p) would otherwise
    // keep the browser's margins on top of the flex gap.
    expect(marginOf('.oms-hover-content .oms-tooltip-title')).toBe('0')
    expect(marginOf('.oms-hover-content p')).toBe('0')
  })
})

describe('styles.css list hooks', () => {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')

  it('library CSS uses no cmdk selectors', () => {
    expect(stripped).not.toMatch(/cmdk-/)
    expect(stripped).not.toContain('[data-value')
    expect(stripped).not.toContain('data-disabled')
  })

  it('library CSS has rules for the item, list and input hooks', () => {
    for (const hook of ['data-oms-item', 'data-oms-list', 'data-oms-input']) {
      const found = rules.some((r) => r.selectors.some((sel) => sel.includes(`[${hook}]`)))
      expect(found, hook).toBe(true)
    }
  })
})
