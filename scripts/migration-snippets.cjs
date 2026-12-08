// Parsing and structure rules for MIGRATION.md. Used by
// check-migration-snippets.mjs (CI) and unit-tested directly.
//
// "Directly above" and "immediately followed by" skip blank lines, because
// Prettier puts a blank line between an HTML line and the block after it.

const FENCE_OPEN = /^(\s*)(`{3,}|~{3,})(.*)$/
const ANCHOR = /<a id="([^"]+)"><\/a>/
const SNIPPET_NAME = /^\s*<!--\s*snippet:\s*([\w.-]+)\s*-->\s*$/
const BANNED_WORDS = /\b(may|consider)\b/gi

// Every fence declares one of these languages, exactly as written here. Only
// `ts` and `tsx` are typechecked; anything else (`typescript`, `TS`, `jsx`,
// `ts title=...`, an untagged fence) would silently skip the typecheck.
const FENCE_TAGS = ['ts', 'tsx', 'sh', 'css', 'html', 'json', 'diff', 'text']

const REQUIRED_HEADINGS = ['What changed', 'Am I affected?', 'What to do']
const OPTIONAL_LAST_HEADING = 'Keep the old behaviour'
const ORDER = [...REQUIRED_HEADINGS, OPTIONAL_LAST_HEADING]

/**
 * Splits the document into lines and finds every fenced code block.
 * @returns {{ lines: string[], fences: Array<{ start: number, end: number, info: string, indent: string }> }}
 *   `start` and `end` are 0-based indexes of the opening and closing fence lines
 *   (`end` is `lines.length` for a fence left open at the end of the file).
 */
function scan(markdown) {
  const lines = markdown.split(/\r?\n/)
  const fences = []
  for (let i = 0; i < lines.length; i++) {
    const open = FENCE_OPEN.exec(lines[i])
    if (!open) continue
    const [, indent, marker, rest] = open
    const info = rest.trim()
    const close = new RegExp(`^\\s*${marker[0]}{${marker.length},}\\s*$`)
    let end = i + 1
    while (end < lines.length && !close.test(lines[end])) end++
    fences.push({ start: i, end, info, indent })
    i = end
  }
  return { lines, fences }
}

/** The document's lines with every fenced line (fences included) blanked out. */
function proseLines(markdown) {
  const { lines, fences } = scan(markdown)
  const out = lines.slice()
  for (const { start, end } of fences) {
    for (let i = start; i <= end && i < out.length; i++) out[i] = ''
  }
  return out
}

function previousNonBlank(lines, index) {
  for (let i = index - 1; i >= 0; i--) if (lines[i].trim() !== '') return i
  return -1
}

function nextNonBlank(lines, index) {
  for (let i = index + 1; i < lines.length; i++) if (lines[i].trim() !== '') return i
  return -1
}

/**
 * Every fenced block whose info string is exactly `ts` or `tsx`.
 * `line` is the 1-based line of the opening fence, so the snippet's first code
 * line is `line + 1`. `code` ends with a newline when it is not empty.
 */
function extractSnippets(markdown) {
  const { lines, fences } = scan(markdown)
  const snippets = []
  for (const { start, end, info, indent } of fences) {
    if (info !== 'ts' && info !== 'tsx') continue
    const body = lines
      .slice(start + 1, end)
      .map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart()))
    const snippet = {
      lang: info,
      code: body.length ? body.join('\n') + '\n' : '',
      line: start + 1,
    }
    const above = previousNonBlank(lines, start)
    const name = above >= 0 ? SNIPPET_NAME.exec(lines[above]) : null
    if (name) snippet.name = name[1]
    snippets.push(snippet)
  }
  return snippets
}

/**
 * Checks the fixed layout of MIGRATION.md. Returns one message per problem;
 * an empty array means the document is well formed. Text inside code fences
 * is ignored by every rule.
 */
function checkStructure(markdown) {
  const lines = proseLines(markdown)
  const problems = []

  // Anchors: each is followed by a `## ` heading, and each id is unique.
  const anchors = new Map()
  const sections = []
  lines.forEach((text, i) => {
    const match = ANCHOR.exec(text)
    if (!match) return
    const id = match[1]
    if (anchors.has(id)) {
      problems.push(`line ${i + 1}: duplicate anchor #${id} (first at line ${anchors.get(id) + 1})`)
      return
    }
    anchors.set(id, i)
    const next = nextNonBlank(lines, i)
    if (next < 0 || !lines[next].startsWith('## ')) {
      problems.push(`line ${i + 1}: anchor #${id} is not followed by a "## " heading`)
      return
    }
    sections.push({ id, heading: next })
  })

  // Summary table: every anchored section has a row that links to it.
  const firstAnchor = lines.findIndex((text) => ANCHOR.test(text))
  const summaryEnd = firstAnchor < 0 ? lines.length : firstAnchor
  const rowTargets = new Set()
  for (let i = 0; i < summaryEnd; i++) {
    if (!lines[i].startsWith('|')) continue
    for (const match of lines[i].matchAll(/\]\(#([^)\s]+)\)/g)) rowTargets.add(match[1])
  }
  for (const [id, i] of anchors) {
    if (!rowTargets.has(id)) {
      problems.push(`line ${i + 1}: section #${id} has no row in the summary table`)
    }
  }

  // After the summary, every `## ` heading belongs to an anchored section.
  for (let i = summaryEnd; i < lines.length; i++) {
    if (!lines[i].startsWith('## ')) continue
    const above = previousNonBlank(lines, i)
    if (above < 0 || !ANCHOR.test(lines[above])) {
      problems.push(`line ${i + 1}: "${lines[i].trim()}" has no <a id> anchor above it`)
    }
  }

  // Sections: the fixed `### ` headings, in order.
  for (const { id, heading } of sections) {
    const found = []
    for (let i = heading + 1; i < lines.length && !lines[i].startsWith('## '); i++) {
      if (lines[i].startsWith('### ')) found.push(lines[i].slice(4).trim())
    }
    const missing = REQUIRED_HEADINGS.filter((h) => !found.includes(h))
    for (const h of missing) {
      problems.push(`line ${heading + 1}: section #${id} is missing "### ${h}"`)
    }
    const positions = found.filter((h) => ORDER.includes(h)).map((h) => ORDER.indexOf(h))
    const inOrder = positions.every((p, k) => k === 0 || p > positions[k - 1])
    if (!inOrder) {
      problems.push(
        `line ${heading + 1}: section #${id} has its headings out of order; expected ` +
          ORDER.map((h) => `"### ${h}"`).join(', ') +
          ` (the last is optional)`,
      )
    }
  }

  // Links: every in-page link points at an anchor.
  lines.forEach((text, i) => {
    for (const match of text.matchAll(/\]\(#([^)\s]+)\)/g)) {
      if (!anchors.has(match[1])) {
        problems.push(`line ${i + 1}: link to #${match[1]} has no matching <a id="${match[1]}">`)
      }
    }
  })

  // Wording: plain and imperative.
  lines.forEach((text, i) => {
    const prose = text.replace(/`[^`]*`/g, '')
    for (const match of prose.matchAll(BANNED_WORDS)) {
      problems.push(
        `line ${i + 1}: avoid the word "${match[1].toLowerCase()}"; say what to do instead ` +
          `(write dates as ISO, e.g. 2026-05-01)`,
      )
    }
  })

  // Fences: every block declares an allowlisted language.
  for (const { start, info } of scan(markdown).fences) {
    if (FENCE_TAGS.includes(info)) continue
    const tag = info === '' ? 'an untagged code fence' : `code fence tagged ${JSON.stringify(info)}`
    problems.push(
      `line ${start + 1}: ${tag} is not checked; tag TypeScript as ts or tsx, ` +
        `or use ${FENCE_TAGS.filter((t) => t !== 'ts' && t !== 'tsx').join('/')}`,
    )
  }

  // Snippet names: unique, so a name finds exactly one block.
  const names = new Map()
  for (const snippet of extractSnippets(markdown)) {
    if (!snippet.name) continue
    if (names.has(snippet.name)) {
      problems.push(
        `line ${snippet.line}: duplicate snippet name "${snippet.name}" ` +
          `(first at line ${names.get(snippet.name)})`,
      )
    } else names.set(snippet.name, snippet.line)
  }

  return problems
}

module.exports = { extractSnippets, checkStructure }
