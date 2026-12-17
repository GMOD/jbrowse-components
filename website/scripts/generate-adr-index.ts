// Generates the ADR index table in
// `agent-docs/architecture-decision-records/README.md` from the ADRs
// themselves, so a new/renamed/re-statused ADR can't drift from the index.
//
// Each `adr-NNN-*.md` carries frontmatter:
//
//   ---
//   status: Accepted | Rejected | Superseded | Closed | Proposed
//   summary: "one line — what was decided"
//   ---
//
// `summary` is the index's Decision column. It is deliberately hand-written
// rather than derived from the `# ADR-NNN: …` title: for a superseded or
// rejected ADR the useful one-liner names the successor or the thing that was
// rejected, which the title doesn't say. A superseded ADR's history stays in
// its body; the row names the successor.
//
// Only the table between the BEGIN/END markers is generated; the prose above it
// is hand-maintained. Runs in `website/scripts/api-docs/markers.ts`.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { markdownTableLines, parseFrontmatter } from './check-utils.ts'
import { MAX_DESCRIPTION_WORDS } from './generate-doc-indexes.ts'
import { rewriteMarkerBlock } from './markerDocs.ts'
import { repoRoot } from './paths.ts'

const adrDir = join(repoRoot, 'agent-docs', 'architecture-decision-records')

const STATUSES = [
  'Accepted',
  'Rejected',
  'Superseded',
  'Closed',
  'Proposed',
] as const

// Numbers whose ADRs were deleted. They keep a row so the gap is explained and
// nobody reuses the number.
export const REMOVED: { range: string; sortKey: number; note: string }[] = [
  ...Object.entries({
    '001': 'Folded into ADR-060',
    '002': 'Folded into ADR-004',
    '003': 'Folded into ADR-006',
    '008': 'Folded into ADR-125',
    '010': 'Folded into ADR-067',
    '016': 'Folded into ADR-144',
    '017': 'Folded into ADR-078',
    '018': 'Folded into ADR-067',
    '023': 'Folded into ADR-067',
    '025': 'Folded into ADR-026',
    '042': 'Folded into ADR-045',
    '046–048': 'Folded into ADR-111',
    '054': 'Folded into ADR-105',
    '057': 'Folded into ADR-068',
    '063': 'Folded into ADR-111',
    '072': 'Folded into ADR-080',
    '075': 'Folded into ADR-092',
    '079': 'Folded into ADR-088',
    '127': 'Folded into ADR-184',
    '214': 'Folded into ADR-217',
    '242': 'Folded into ADR-245',
    '250': 'Folded into ADR-255',
    '299':
      'Moved to bandage-core, which the graph grammar it decided belongs to',
  }).map(([range, note]) => ({
    range,
    sortKey: Number.parseInt(range, 10),
    note,
  })),
  {
    range: '013–015',
    sortKey: 13,
    note: 'Graph-genome ADRs (bubble shape, chain contraction, cross-path symmetry) — deleted with `graph-core`; numbers not reused',
  },
]

interface Adr {
  sortKey: number
  row: string[]
}

// The index is the only thing that lists the ADRs, so a file this loop skips is
// a decision nobody can find. Anything but the README that isn't named
// `adr-NNN-<slug>.md` is therefore an error rather than a quiet `continue` — a
// mis-numbered or mis-cased name is exactly the mistake that would otherwise
// leave a new ADR written, committed, and absent from the table with every
// check still green.
// Every file is judged before anything throws, so one run names all of them.
// Adding a batch of ADRs is the normal case here, and the same omission tends
// to repeat across the batch — reporting the first would mean one round trip
// per file.
function collectAdrs() {
  const adrs: Adr[] = []
  const problems: string[] = []
  for (const file of readdirSync(adrDir)) {
    const num = /^adr-(\d+)-.*\.md$/.exec(file)?.[1]
    if (num === undefined) {
      if (file !== 'README.md' && file.endsWith('.md')) {
        problems.push(
          `${file}: not named \`adr-NNN-<slug>.md\`, so it would be silently missing from the index. Rename it, or move it out of the directory`,
        )
      }
      continue
    }
    const fm = parseFrontmatter(readFileSync(join(adrDir, file), 'utf8'))
    const { status, summary } = fm ?? {}
    if (status === undefined || summary === undefined) {
      problems.push(`${file}: frontmatter needs both status and summary`)
    } else if (!STATUSES.includes(status as (typeof STATUSES)[number])) {
      problems.push(
        `${file}: status "${status}" is not one of ${STATUSES.join(', ')}`,
      )
    } else if (summary.trim().split(/\s+/).length > MAX_DESCRIPTION_WORDS) {
      problems.push(
        `${file}: summary is ${summary.trim().split(/\s+/).length} words, over ${MAX_DESCRIPTION_WORDS}. The index is read whole, so keep the row to what was decided and move the rest into the ADR`,
      )
    } else {
      adrs.push({
        sortKey: Number(num),
        row: [`[${num}](${file})`, status, summary],
      })
    }
  }
  if (problems.length) {
    throw new Error(
      `${problems.length} ADR(s) cannot be indexed:\n${problems
        .map(p => `  ${p}`)
        .join('\n')}`,
    )
  }
  for (const { range, sortKey, note } of REMOVED) {
    adrs.push({ sortKey, row: [range, 'Removed', note] })
  }
  return adrs.sort((a, b) => a.sortKey - b.sortKey)
}

export function writeAdrIndex() {
  return rewriteMarkerBlock(
    'ADR_INDEX',
    markdownTableLines(
      ['ADR', 'Status', 'Decision'],
      collectAdrs().map(a => a.row),
    ).join('\n'),
  )
}
