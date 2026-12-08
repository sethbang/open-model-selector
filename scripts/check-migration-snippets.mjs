// Checks MIGRATION.md: its fixed section layout, and that every `ts` / `tsx`
// code block typechecks against the built package in dist/.
//
// Usage: node scripts/check-migration-snippets.mjs MIGRATION.md
//
// Each snippet becomes its own module, so a snippet declares everything it
// uses. Errors are reported as MIGRATION.md:<line>:<column>.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { extractSnippets, checkStructure } = require('./migration-snippets.cjs')

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = process.argv[2]
if (!file) {
  console.error('usage: node scripts/check-migration-snippets.mjs <file>')
  process.exit(2)
}
const label = path.relative(process.cwd(), path.resolve(file)) || file
const markdown = readFileSync(file, 'utf8')

const problems = checkStructure(markdown)
if (problems.length) {
  for (const p of problems) console.error(`${label}: ${p}`)
  console.error(`\n${problems.length} structure problem(s) in ${label}.`)
  process.exit(1)
}

const typings = {
  'open-model-selector': path.join(repo, 'dist', 'index.d.ts'),
  'open-model-selector/utils': path.join(repo, 'dist', 'utils.d.ts'),
}
if (!Object.values(typings).every((p) => existsSync(p))) {
  console.error('dist/ type declarations not found: run npm run build first.')
  process.exit(1)
}

const snippets = extractSnippets(markdown)
if (snippets.length === 0) {
  console.log(`${label}: structure OK, no ts/tsx snippets to typecheck.`)
  process.exit(0)
}

const dir = path.join(repo, 'node_modules', '.cache', 'oms-migration-snippets')
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })

const byFile = new Map()
snippets.forEach((snippet, n) => {
  const name = `snippet-${n + 1}.${snippet.lang}`
  writeFileSync(path.join(dir, name), `${snippet.code}export {}\n`)
  byFile.set(name, snippet)
})

const tsconfig = {
  compilerOptions: {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    jsx: 'react-jsx',
    module: 'esnext',
    moduleResolution: 'bundler',
    target: 'es2022',
    paths: Object.fromEntries(Object.entries(typings).map(([k, v]) => [k, [v]])),
  },
  include: ['*.ts', '*.tsx'],
}
writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2) + '\n')

const tsc = require.resolve('typescript/bin/tsc')
const result = spawnSync(process.execPath, [tsc, '-p', dir, '--pretty', 'false'], {
  encoding: 'utf8',
})
if (result.error) throw result.error

// tsc prints `file(line,col): error TSxxxx: message`, with continuation lines
// indented underneath.
const output = `${result.stdout}${result.stderr}`
const reports = []
for (const raw of output.split(/\r?\n/)) {
  if (!raw.trim()) continue
  const m = /^(.*?)\((\d+),(\d+)\): (error|warning) (TS\d+): (.*)$/.exec(raw)
  if (!m) {
    if (reports.length && /^\s/.test(raw)) reports[reports.length - 1] += `\n${raw}`
    else reports.push(raw)
    continue
  }
  const [, where, line, col, , code, message] = m
  const snippet = byFile.get(path.basename(where))
  if (!snippet) {
    reports.push(`${where}(${line},${col}): ${code}: ${message}`)
    continue
  }
  const mdLine = snippet.line + Number(line)
  const name = snippet.name ? ` [snippet: ${snippet.name}]` : ''
  reports.push(`${label}:${mdLine}:${col}${name} ${code}: ${message}`)
}

if (result.status !== 0 || reports.length) {
  for (const r of reports) console.error(r)
  console.error(`\n${label}: ${snippets.length} snippet(s) checked; typecheck failed.`)
  process.exit(1)
}
console.log(`${label}: structure OK, ${snippets.length} snippet(s) typecheck.`)
