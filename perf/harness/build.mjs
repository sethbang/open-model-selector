// Builds the perf harness page once per variant (full, noTooltip).
//
//   node perf/harness/build.mjs     (or `npm run perf:build`)
//
// vite.config.ts reads PERF_VARIANT when it is loaded, so the variable is set
// before each build() call. Output goes to perf/results/harness-<variant>/.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const configFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'vite.config.ts')

for (const variant of ['full', 'noTooltip']) {
  process.env.PERF_VARIANT = variant
  console.log(`building harness variant: ${variant}`)
  await build({ configFile })
}
