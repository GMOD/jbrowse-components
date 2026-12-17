// Generates agent-docs/TODO.md's tables — and the sentence that counts them —
// from the entries under agent-docs/todo/, one section per `metadata.category`
// that has entries. An empty category renders no heading at all.
//
// This replaced a hand-maintained index and the checker that guarded it. The
// argument for checking rather than generating was that two of the three
// columns — the area and the first move on work nobody has started — are
// editorial judgements a generator would have to invent or drop. That is an
// argument about where the judgement is WRITTEN, not about who assembles the
// table: an entry now carries its own `area`, `first_move` and `order` in the
// frontmatter beside the `category` it already had, so the judgement stays with
// the entry and the table is derived. Editing an entry no longer means editing
// two files, and a row cannot drift from the doc it points at.
//
// `order` is the position within the entry's table, and it stays editorial —
// each table's prose says what its order is by. Two entries in one table cannot
// share a number; gaps are fine, since a closed entry leaves one.
//
// The row label is the entry's own `# ` heading, so an entry is spelled one way
// in the file and in the index.
//
// The counts sentence is here because it rots the same way the table did: it
// had already drifted to "Nine are blocked on a visual call" against seven
// entries, which is what got the old checker its one derived-prose check.
//
// Runs in `website/scripts/api-docs/markers.ts`.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import {
  markdownTableLines,
  parseFrontmatter,
  parseMetadata,
} from './check-utils.ts'
import { rewriteMarkerBlock } from './markerDocs.ts'
import { repoRoot } from './paths.ts'

const TABLES = [
  {
    category: 'ready',
    heading: 'Ready to take',
    intro:
      "Checks owed on code that landed in the v5 window come first. The release candidate's two weeks in real use go here the moment a date exists.",
    verb: ['is', 'are'],
    clause: 'ordinary work someone can pick up',
  },
  {
    category: 'visual-call',
    heading: 'Blocked on a visual call',
    intro: '',
    verb: ['is', 'are'],
    clause: "blocked on a visual call that is not the implementer's to make",
  },
  {
    category: 'measure-first',
    heading:
      'Measure first: the premise or the cost attribution is unconfirmed',
    intro:
      'Only about something v5 itself changed. What gates a build nobody has committed to is a proposal.',
    verb: ['opens', 'open'],
    clause:
      'with an instruction to go measure something, because the premise is not established and building first would be guessing',
  },
]

const NUMBER_WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
  'Twenty',
]

function numberWord(n: number, capitalized = false): string {
  const word = NUMBER_WORDS[n]
  if (word === undefined) {
    throw new Error(
      `agent-docs/todo/ holds ${n} entries in one category, past the end of NUMBER_WORDS in website/scripts/generate-todo-index.ts. Add the words.`,
    )
  }
  return capitalized ? word : word.toLowerCase()
}

function wrap(sentence: string, width = 80): string[] {
  const lines: string[] = []
  for (const word of sentence.split(' ')) {
    const line = lines.at(-1)
    if (line === undefined || `${line} ${word}`.length > width) {
      lines.push(word)
    } else {
      lines[lines.length - 1] = `${line} ${word}`
    }
  }
  return lines
}

interface Entry {
  file: string
  title: string
  category: string
  area: string
  firstMove: string
  order: number
}

const todoDir = join(repoRoot, 'agent-docs', 'todo')

function readEntry(file: string): Entry {
  const rel = `agent-docs/todo/${file}`
  const text = readFileSync(join(todoDir, file), 'utf8')
  const fm = parseFrontmatter(text)
  const meta = parseMetadata(text)
  if (!fm?.name || !fm.description) {
    throw new Error(
      `${rel}: no \`name:\`/\`description:\` frontmatter — without them the entry is invisible to anyone scanning the directory (see agent-docs/CLAUDE.md)`,
    )
  }
  const title = /^#\s+(.*\S)\s*$/m.exec(text)?.[1]
  if (!title) {
    throw new Error(`${rel}: no \`# \` heading, which is the index row's label`)
  }
  const missing = ['category', 'area', 'first_move', 'order'].filter(
    k => !meta[k],
  )
  if (missing.length) {
    throw new Error(
      `${rel}: \`metadata\` is missing ${missing.join(', ')}. Every field the index row carries lives there now — the row is generated from it.`,
    )
  }
  if (!TABLES.some(t => t.category === meta.category)) {
    throw new Error(
      `${rel}: \`category: ${meta.category}\` is not one of ${TABLES.map(t => t.category).join(', ')}, so the entry has no table to sit in.`,
    )
  }
  const order = Number(meta.order)
  if (!Number.isInteger(order)) {
    throw new Error(`${rel}: \`order: ${meta.order}\` is not a whole number`)
  }
  return {
    file,
    title,
    category: meta.category!,
    area: meta.area!,
    firstMove: meta.first_move!,
    order,
  }
}

export function writeTodoIndex() {
  const entries = (existsSync(todoDir) ? readdirSync(todoDir) : [])
    .filter(f => f.endsWith('.md'))
    .map(readEntry)
    .sort((a, b) => a.order - b.order || a.file.localeCompare(b.file, 'en'))

  const byCategory = (category: string) =>
    entries.filter(e => e.category === category)

  // A tie sorts by filename, which renders a plausible table in an order nobody
  // chose — the one way `order` can be wrong without looking wrong. Gaps stay
  // legal: a closed entry leaves one, and renumbering the survivors is churn.
  for (const { category } of TABLES) {
    const seen = new Map<number, string>()
    for (const entry of byCategory(category)) {
      const other = seen.get(entry.order)
      if (other) {
        throw new Error(
          `agent-docs/todo/${entry.file} and ${other} both declare \`order: ${entry.order}\` in the ${category} table, so which one comes first is the filenames rather than a decision. Give one of them another number.`,
        )
      }
      seen.set(entry.order, entry.file)
    }
  }

  const sections = TABLES.filter(
    ({ category }) => byCategory(category).length > 0,
  ).map(({ category, heading, intro }) =>
    [
      `## ${heading}`,
      ...(intro ? [wrap(intro).join('\n')] : []),
      markdownTableLines(
        ['Item', 'Area', 'First move'],
        byCategory(category).map(e => [
          `[${e.title}](todo/${e.file})`,
          e.area,
          e.firstMove,
        ]),
      ).join('\n'),
    ].join('\n\n'),
  )
  const tables = rewriteMarkerBlock(
    'TODO_TABLES',
    sections.length ? sections.join('\n\n') : '_No entries._',
  )

  const clauses = TABLES.map(({ category, verb, clause }) => {
    const n = byCategory(category).length
    return `${numberWord(n)} ${verb[n === 1 ? 0 : 1]} ${clause}`
  })
  const counts = rewriteMarkerBlock(
    'TODO_COUNTS',
    // Wrapped, because this block is prose in a hand-wrapped file rather than a
    // table — an 80-column paragraph among 80-column paragraphs.
    wrap(
      entries.length === 0
        ? 'The list is empty.'
        : `${numberWord(entries.length, true)} ${entries.length === 1 ? 'entry is' : 'entries are'} on the list: ${clauses
            .slice(0, -1)
            .join(', ')}, and ${clauses.at(-1)}.`,
    ).join('\n'),
  )

  return [...tables, ...counts]
}
