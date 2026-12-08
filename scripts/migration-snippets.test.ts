import { createRequire } from 'node:module'

import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { extractSnippets, checkStructure } = require('./migration-snippets.cjs') as {
  extractSnippets: (
    markdown: string,
  ) => Array<{ lang: 'ts' | 'tsx'; code: string; line: number; name?: string }>
  checkStructure: (markdown: string) => string[]
}

// Sections are written the way Prettier formats them: a blank line between the
// anchor and its heading, and between a snippet comment and its fence.
function section(anchor: string, headings: string[], body = 'Text.'): string {
  return [
    `<a id="${anchor}"></a>`,
    '',
    `## Title for ${anchor}`,
    '',
    ...headings.flatMap((h) => [`### ${h}`, '', body, '']),
  ].join('\n')
}

const REQUIRED = ['What changed', 'Am I affected?', 'What to do']

function doc(...sections: string[]): string {
  const anchors = sections.map((s) => /<a id="([^"]+)"><\/a>/.exec(s)?.[1])
  return [
    '# Migration',
    '',
    '| Change | Who is affected | Effort | Section |',
    '| --- | --- | --- | --- |',
    ...anchors.map((a) => `| ${a} | Everyone. | none | [${a}](#${a}) |`),
    '',
    ...sections,
  ].join('\n')
}

describe('extractSnippets', () => {
  it('returns ts and tsx fences with their 1-based start line and skips sh fences', () => {
    const md = [
      '# Title', // 1
      '', // 2
      '```ts', // 3
      'const a = 1', // 4
      '```', // 5
      '', // 6
      '```sh', // 7
      'npm install', // 8
      '```', // 9
      '', // 10
      '```tsx', // 11
      'const b = <div />', // 12
      'const c = 2', // 13
      '```', // 14
      '```css', // 15
      '.a {}', // 16
      '```', // 17
    ].join('\n')
    expect(extractSnippets(md)).toEqual([
      { lang: 'ts', code: 'const a = 1\n', line: 3 },
      { lang: 'tsx', code: 'const b = <div />\nconst c = 2\n', line: 11 },
    ])
  })

  it('reads a snippet name from the comment directly above the fence', () => {
    const md = [
      'Some text.',
      '<!-- snippet: restore-old-types -->',
      '',
      '```ts',
      'const a = 1',
      '```',
      '',
      'Unrelated text.',
      '',
      '```ts',
      'const b = 2',
      '```',
    ].join('\n')
    const snippets = extractSnippets(md)
    expect(snippets[0].name).toBe('restore-old-types')
    expect(snippets[1].name).toBeUndefined()
  })
})

describe('checkStructure', () => {
  it('accepts a section with the three required headings in order', () => {
    expect(checkStructure(doc(section('model-types', REQUIRED)))).toEqual([])
    expect(checkStructure(doc(section('prices', [...REQUIRED, 'Keep the old behaviour'])))).toEqual(
      [],
    )
  })

  it('reports a missing "Am I affected?" heading by anchor', () => {
    const problems = checkStructure(doc(section('provider', ['What changed', 'What to do'])))
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('#provider')
    expect(problems[0]).toContain('Am I affected?')
  })

  it('reports headings that are out of order', () => {
    const problems = checkStructure(
      doc(section('provider', ['Am I affected?', 'What changed', 'What to do'])),
    )
    expect(problems.join('\n')).toContain('#provider')
  })

  it('reports an anchor that is not followed by a level-2 heading', () => {
    const md = doc(section('colors', REQUIRED)).replace('## Title for colors', 'Plain text.')
    expect(checkStructure(md).join('\n')).toContain('#colors')
  })

  it('reports duplicate anchors', () => {
    const problems = checkStructure(doc(section('prices', REQUIRED), section('prices', REQUIRED)))
    expect(problems.join('\n')).toMatch(/duplicate.*#prices/i)
  })

  it('reports a summary link to a missing anchor', () => {
    const md = doc(section('model-types', REQUIRED)).replace(
      '| Everyone. | none | [model-types](#model-types) |',
      '| Everyone. | none | [model-types](#no-such-section) |',
    )
    const problems = checkStructure(md)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('#no-such-section')
  })

  it('reports "may" outside code and ignores it inside a code fence', () => {
    const inCode = doc(section('model-types', REQUIRED)) + '\n```ts\n// you may do this\n```\n'
    expect(checkStructure(inCode)).toEqual([])

    const inProse = doc(section('model-types', REQUIRED, 'You May need this.'))
    const problems = checkStructure(inProse)
    expect(problems.length).toBeGreaterThan(0)
    expect(problems.join('\n')).toMatch(/"may"/)
  })

  it('reports "consider" outside code but not words that contain it', () => {
    expect(checkStructure(doc(section('colors', REQUIRED, 'Consider this.')))).not.toEqual([])
    expect(checkStructure(doc(section('colors', REQUIRED, 'It was considered.')))).toEqual([])
  })

  it('ignores headings and anchors inside code fences', () => {
    const md =
      doc(section('colors', REQUIRED)) + '\n```sh\n## not a heading\n<a id="colors"></a>\n```\n'
    expect(checkStructure(md)).toEqual([])
  })
})
