// Every ADR and ideas/ citation in the tracked tree resolves: code comments,
// lint messages, docs and skills alike.
//
//   - `ADR-NNN` or `adr-NNN` names an ADR file. A removed number fails with the
//     note the ADR index gives it (REMOVED in generate-adr-index.ts), so the
//     citation can move to the ADR it was folded into.
//   - `adr-NNN-<slug>.md` names that exact file, so a renamed slug fails too.
//   - `ideas/<folder>/<file>.md` names a parked proposal. ADRs are exempt (a
//     decision records the proposal it closed), and so is a citation of another
//     repo's ideas/, written as that repo's possessive: gfa-to-tabix's
//     `ideas/…`.
//
// A path after `git show <rev>:` names a file at that revision and is skipped,
// as repoPathRefs skips it.
//
// Run: `node website/scripts/check-doc-citations.ts`, or the root
// `pnpm check-docs`.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { reportProblems } from './check-utils.ts'
import { REMOVED } from './generate-adr-index.ts'
import { repoRoot } from './paths.ts'

const adrDir = join(repoRoot, 'agent-docs', 'architecture-decision-records')
const ideasDir = join(repoRoot, 'agent-docs', 'ideas')

const adrFiles = new Set(readdirSync(adrDir))
const adrByNumber = new Map<number, string>()
for (const file of adrFiles) {
  const num = /^adr-(\d+)-/.exec(file)?.[1]
  if (num) {
    adrByNumber.set(Number(num), file)
  }
}

const removedNote = new Map<number, string>()
for (const { range, note } of REMOVED) {
  const [lo, hi = lo] = range.split('–').map(n => Number.parseInt(n, 10))
  for (let n = lo!; n <= hi!; n++) {
    removedNote.set(n, note)
  }
}

function grep(pattern: string, ...pathspecs: string[]) {
  const out = spawnSync(
    'git',
    ['grep', '-n', '-I', '-E', '-i', pattern, '--', ...pathspecs],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  ).stdout
  return out
    .split('\n')
    .filter(Boolean)
    .map(l => {
      const m = /^([^:]+):(\d+):(.*)$/.exec(l)!
      return { file: m[1]!, line: m[2]!, text: m[3]! }
    })
}

const afterGitShow = (text: string, index: number) =>
  /git show \S*:\S*$/.test(text.slice(0, index))

const problems: string[] = []

for (const { file, line, text } of grep('adr-[0-9]{3}')) {
  const where = `${file}:${line}`
  for (const m of text.matchAll(
    /(?<![\w-])adr-(\d{3})(?!\d)(-[a-z0-9-]+\.md)?/gi,
  )) {
    const num = Number(m[1])
    const named = m[2] ? `adr-${m[1]}${m[2]}` : undefined
    if (afterGitShow(text, m.index)) {
      continue
    }
    const actual = adrByNumber.get(num)
    if (!actual) {
      const note = removedNote.get(num)
      problems.push(
        note
          ? `${where}: cites ADR-${m[1]}, which was removed: ${note}`
          : `${where}: cites ADR-${m[1]}, which has no file in agent-docs/architecture-decision-records/`,
      )
    } else if (named && named !== actual) {
      problems.push(`${where}: cites ${named}; the file is ${actual}`)
    }
  }
}

const IDEA_CITE =
  /(?<![\w-])(?:agent-docs\/)?ideas\/((?:[A-Za-z0-9_-]+\/)?[A-Za-z0-9._-]+\.md)/g
const OTHER_REPOS_POSSESSIVE = /[\w-]+['’]s `$/

for (const { file, line, text } of grep(
  'ideas/[A-Za-z0-9_/.-]+\\.md',
  ':!agent-docs/architecture-decision-records',
)) {
  for (const m of text.matchAll(IDEA_CITE)) {
    // The possessive may sit at the end of the line above, wrapped.
    const before = `${
      m.index === 0 || /^\s*`$/.test(text.slice(0, m.index))
        ? readFileSync(join(repoRoot, file), 'utf8')
            .split('\n')
            [Number(line) - 2]?.trimEnd()
        : ''
    } ${text.slice(0, m.index).trimStart()}`
    if (
      afterGitShow(text, m.index) ||
      OTHER_REPOS_POSSESSIVE.test(before) ||
      existsSync(join(ideasDir, m[1]!))
    ) {
      continue
    }
    problems.push(
      `${file}:${line}: cites ideas/${m[1]}, which does not exist. Point at where the proposal went (an ADR, another folder) or drop the citation`,
    )
  }
}

reportProblems(problems, 'Every ADR and ideas/ citation resolves.')
