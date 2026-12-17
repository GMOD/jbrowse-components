// An ADR's `## Status` section stays at three non-blank lines: the verdict,
// the date, and what amends it. An amendment's rule goes in the Decision
// section as a present-tense sentence, and its history stays in git.
//
// Run: `node website/scripts/check-adr-status.ts`, or the root
// `pnpm check-docs`.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { reportProblems } from './check-utils.ts'
import { repoRoot } from './paths.ts'

const MAX_LINES = 3
const adrDir = join(repoRoot, 'agent-docs', 'architecture-decision-records')

function statusLines(text: string) {
  const lines = text.split('\n')
  const start = lines.findIndex(l => /^##\s+Status\s*$/.test(l))
  if (start === -1) {
    return 0
  }
  let n = 0
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) {
      break
    }
    if (line.trim()) {
      n++
    }
  }
  return n
}

const problems: string[] = []
for (const file of readdirSync(adrDir).sort((a, b) =>
  a.localeCompare(b, 'en'),
)) {
  if (/^adr-\d+-.*\.md$/.test(file)) {
    const n = statusLines(readFileSync(join(adrDir, file), 'utf8'))
    if (n > MAX_LINES) {
      problems.push(
        `${file}: ## Status runs ${n} non-blank lines, over ${MAX_LINES}. Say the verdict, the date and what amends it; the amendment's rule goes in Decision, its history in git`,
      )
    }
  }
}

reportProblems(
  problems,
  `No ADR's ## Status section runs past ${MAX_LINES} lines.`,
)
