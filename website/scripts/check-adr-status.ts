// An ADR's `## Status` section stays at three non-blank lines: the verdict, the
// date, and what amends it. Amendment history piled up there instead, so the
// ADRs that already run longer are held at their current length in
// adrStatusBaseline.json; a new ADR gets three, an old one may only shrink, and
// one back under the cap must leave the baseline.
//
// Run: `node website/scripts/check-adr-status.ts` (`--write` records the
// current lengths), or the root `pnpm check-docs`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { reportProblems } from './check-utils.ts'
import { repoRoot } from './paths.ts'

const MAX_LINES = 3
const adrDir = join(repoRoot, 'agent-docs', 'architecture-decision-records')
const baselinePath = join(repoRoot, 'website/scripts/adrStatusBaseline.json')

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

const lengths: Record<string, number> = {}
for (const file of readdirSync(adrDir).sort((a, b) => a.localeCompare(b, 'en'))) {
  if (/^adr-\d+-.*\.md$/.test(file)) {
    const n = statusLines(readFileSync(join(adrDir, file), 'utf8'))
    if (n > MAX_LINES) {
      lengths[file] = n
    }
  }
}

if (process.argv.includes('--write')) {
  writeFileSync(baselinePath, `${JSON.stringify(lengths, null, 2)}\n`)
}

const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as Record<
  string,
  number
>
const problems: string[] = []
for (const [file, n] of Object.entries(lengths)) {
  const allowed = baseline[file] ?? MAX_LINES
  if (n > allowed) {
    problems.push(
      `${file}: ## Status runs ${n} non-blank lines, over ${allowed}. Say the verdict, the date and what amends it; the amendment itself goes in the body or the amending ADR`,
    )
  }
}
for (const [file, n] of Object.entries(baseline)) {
  if ((lengths[file] ?? 0) < n) {
    problems.push(
      `${file}: ## Status is now ${lengths[file] ?? `at most ${MAX_LINES}`} lines; lower its entry in website/scripts/adrStatusBaseline.json (or rerun with --write)`,
    )
  }
}

reportProblems(
  problems,
  `No ADR's ## Status section grew past ${MAX_LINES} lines or its baseline.`,
)
