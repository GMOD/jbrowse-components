// Fails when a section of website/scripts/api-docs/coverage-gaps.txt counts
// more names than scripts/docCoverageBaseline.json allows.
//
// The gap list is an autogen output, and autogen's fix for a stale output is to
// rewrite it, which pre-push does and commits. So the list records a new gap
// without ever refusing one: the orphaned member tags went from 7 to 96 in a
// single week of November 2026 inside "pre-push autofix" commits. This check
// reads the committed list rather than building the program again, and is a
// ratchet over a committed baseline, so it is deliberately not a
// scripts/autogen.ts generator: autogen would write the new count into the
// baseline instead of forcing the decision.
//
// A count that grows fails. A count that falls passes and asks for `--write`,
// which lowers the baseline, with a reason in the commit. A baseline section
// the list no longer prints fails too: a renamed or dropped section would
// otherwise stop being counted without anyone deciding so.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { coverageChanges } from './docCoverage.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const gapsPath = join(root, 'website/scripts/api-docs/coverage-gaps.txt')
const baselinePath = join(root, 'scripts/docCoverageBaseline.json')

function sectionCounts() {
  return Object.fromEntries(
    [...readFileSync(gapsPath, 'utf8').matchAll(/^# (.+) \((\d+)\)$/gm)].map(
      ([, title, count]) => [title!, Number(count)],
    ),
  )
}

const counts = sectionCounts()

if (process.argv.includes('--write')) {
  writeFileSync(baselinePath, `${JSON.stringify(counts, null, 2)}\n`)
  console.log(`wrote scripts/docCoverageBaseline.json`)
} else {
  const baseline: Record<string, number> = JSON.parse(
    readFileSync(baselinePath, 'utf8'),
  )
  const { grew, fell, missing } = coverageChanges(counts, baseline)
  if (missing.length > 0) {
    console.error(
      `Documentation coverage sections missing from website/scripts/api-docs/coverage-gaps.txt:\n${missing
        .map(title => `  ${title}`)
        .join(
          '\n',
        )}\n\nA section stopped being counted. If it was renamed or removed on purpose, run\n  node scripts/check-doc-coverage.ts --write\nand say why in the commit.`,
    )
    process.exitCode = 1
  }
  if (grew.length > 0) {
    console.error(
      `Documentation coverage gaps grew:\n${grew
        .map(
          ([title, count]) => `  ${title}: ${baseline[title] ?? 0} -> ${count}`,
        )
        .join(
          '\n',
        )}\n\nThe names are in website/scripts/api-docs/coverage-gaps.txt, under a line saying what clears them. Clear the new ones; if a gap is deliberate, run\n  node scripts/check-doc-coverage.ts --write\nand say why in the commit.`,
    )
    process.exitCode = 1
  } else if (missing.length === 0) {
    console.log(
      fell.length > 0
        ? `Documentation coverage improved (${fell
            .map(([title, count]) => `${title}: ${baseline[title]} -> ${count}`)
            .join(
              '; ',
            )}); run node scripts/check-doc-coverage.ts --write to lower the baseline.`
        : 'Documentation coverage gaps match the baseline',
    )
  }
}
