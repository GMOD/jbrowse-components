// Prints every display setting's spelling as markdown tables, read off the
// committed config JSON schema, for a review of the config surface:
//
//   node scripts/printConfigSpellings.ts
//
// A slot compares as its path from the last `encoding`, `facet`, `tooltip`,
// `labels`, `mark` or `placement` segment; the segments before it name the part
// after the display. configSpellingRulings.ts holds the `why` of each path that
// differs, and its test fails on one that changed or has no ruling.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { markdownTableLines } from '../website/scripts/check-utils.ts'
import { slotPathsByType } from './configSlotPaths.ts'
import { RULINGS, SWITCH_NAME_RULINGS } from './configSpellingRulings.ts'
import {
  byName,
  code,
  displayTypes,
  divergentShapes,
  short,
} from './configSpellingShapes.ts'

import type { JsonSchema } from './configJsonSchema.ts'

const ROOT = path.resolve(import.meta.dirname, '..')

function readConfigSchema() {
  const { version } = JSON.parse(
    readFileSync(path.join(ROOT, 'products/jbrowse-web/package.json'), 'utf8'),
  ) as { version: string }
  const major = version.split('.')[0]
  const schema: JsonSchema = JSON.parse(
    readFileSync(
      path.join(ROOT, `website/static/schema/v${major}/config.json`),
      'utf8',
    ),
  )
  return schema
}

const schema = readConfigSchema()
const live = slotPathsByType(schema, { live: true })
const all = slotPathsByType(schema)
const displays = displayTypes(live)

const divergentRows = () =>
  [...divergentShapes(schema)].flatMap(([slot, bySlot]) =>
    [...bySlot].map(([members, holders], variant) => [
      `\`${slot}\``,
      members ? code(members.split(' ')) : '(leaf)',
      holders.join(', '),
      variant === 0 ? (RULINGS[slot]?.why ?? '') : '',
    ]),
  )

const topLevel = (lines: Iterable<string>) =>
  new Set([...lines].map(line => line.split(/[.=[{]/)[0]!).sort(byName))

function wordRows() {
  const contexts = new Map<string, Map<string, Set<string>>>()
  for (const type of displays) {
    for (const line of live.get(type)!) {
      const slot = line.split('=')[0]!
      const segments = slot.split('.')
      const word = segments.at(-1)!.replace(/(\[\]|\{\})+$/, '')
      const parent = segments.slice(0, -1).join('.') || '(top)'
      const byParent = contexts.get(word) ?? new Map<string, Set<string>>()
      byParent.set(parent, (byParent.get(parent) ?? new Set()).add(short(type)))
      contexts.set(word, byParent)
    }
  }
  return [...contexts]
    .sort(([a], [b]) => byName(a, b))
    .map(([word, byParent]) => [
      `\`${word}\``,
      String(new Set([...byParent.values()].flatMap(types => [...types])).size),
      [...byParent.keys()]
        .sort(byName)
        .map(parent => (parent === '(top)' ? parent : `\`${parent}\``))
        .join(' '),
    ])
}

const ownWordRows = () =>
  displays.map(type => [short(type), code(topLevel(live.get(type)!))])

const retiredRows = () =>
  displays
    .map(type => {
      const current = topLevel(live.get(type)!)
      const retired = [...topLevel(all.get(type)!)].filter(
        word => !current.has(word),
      )
      return [short(type), code(retired)]
    })
    .filter(([, retired]) => retired)

const openLines = Object.entries(RULINGS).flatMap(([slot, { open }]) =>
  open ? [`- \`${slot}\`: ${open}`] : [],
)

const tables = [
  [
    'Where a shared path differs',
    ['Path', 'Members or values', 'Who', 'Why'],
    divergentRows(),
  ],
  ['Settings by display', ['Display', 'Settings'], ownWordRows()],
  ['Every word', ['Word', 'Displays', 'Sits under'], wordRows()],
  ['Retired keys', ['Display', 'Retired keys'], retiredRows()],
] as const

for (const [title, lines] of [
  ['Open differences', openLines.length > 0 ? openLines : ['None.']],
  [
    'Booleans named for a verb',
    Object.entries(SWITCH_NAME_RULINGS).map(
      ([setting, why]) => `- \`${setting}\`: ${why}`,
    ),
  ],
  ...tables.map(
    ([name, headers, rows]) =>
      [name, markdownTableLines([...headers], rows)] as const,
  ),
] as const) {
  console.log(`## ${title}\n\n${lines.join('\n')}\n`)
}
