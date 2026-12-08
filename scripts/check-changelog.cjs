const { execFileSync } = require('child_process')

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Pure check: did the diff since the last tag add a `## [<version>]` heading?
 * Fails closed: a missing tag, an unreadable diff, or no added heading is not ok.
 */
function checkChangelog({ lastTag, changelogDiff, version }) {
  if (!lastTag) {
    return {
      ok: false,
      message:
        'No previous git tag was found, so CHANGELOG.md cannot be compared against a release. Fetch tags (git fetch --tags) and run npm version again.',
    }
  }
  if (changelogDiff === null || changelogDiff === undefined) {
    return {
      ok: false,
      message: `Could not read the CHANGELOG.md diff since ${lastTag}.`,
    }
  }
  const heading = new RegExp('^\\+## \\[' + escapeRegExp(version) + '\\]', 'm')
  if (!heading.test(changelogDiff)) {
    return {
      ok: false,
      message:
        `CHANGELOG.md has no "## [${version}]" heading added since ${lastTag}. ` +
        `Add a "## [${version}]" section describing this release, then run npm version again.`,
    }
  }
  return { ok: true, message: `CHANGELOG.md adds a "## [${version}]" section since ${lastTag}.` }
}

function git(args) {
  try {
    return execFileSync('git', args, {
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024,
    })
      .toString()
      .trim()
  } catch {
    return null
  }
}

function main() {
  const version = require('../package.json').version
  const lastTag = git(['describe', '--tags', '--abbrev=0']) || null
  // `git diff <tag>` compares the working tree, so uncommitted edits count.
  const changelogDiff = lastTag ? git(['diff', lastTag, '--', 'CHANGELOG.md']) : null
  const result = checkChangelog({ lastTag, changelogDiff, version })
  if (!result.ok) {
    // The "version" lifecycle runs after the package.json bump but before the
    // git commit and tag, so a non-zero exit prevents tagging without an entry.
    console.error('\x1b[31m✖ Error: ' + result.message + '\x1b[0m')
    process.exit(1)
  }
  console.log('✅ ' + result.message)
}

module.exports = { checkChangelog }

if (require.main === module) main()
