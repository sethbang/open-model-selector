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
