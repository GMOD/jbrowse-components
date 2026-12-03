import fs from 'node:fs'

import { slotPathsByType } from '../../../scripts/configSlotPaths.ts'
import { rewriteGroupedMarkerBlocks } from '../markerDocs.ts'
import { schemaJsonPath } from './colorChannels.ts'
import { markdownTable } from './markdown.ts'

const SETTINGS: Record<string, string> = {
  color: 'encoding.color',
  y: 'encoding.y',
  facet: 'facet',
  rows: 'rows',
  filter: 'filter',
}

// Each display's live slot paths, and the same for each view whose launch keys
// carry a shared setting, as synteny's color and filter do
function slotPathsByOwner() {
  const schema = JSON.parse(fs.readFileSync(schemaJsonPath(), 'utf8')) as {
    $defs: Record<string, unknown>
  }
  const views = Object.fromEntries(
    Object.entries(schema.$defs)
      .filter(([name]) => name.endsWith('ViewKeys'))
      .map(([name, def]) => [name.replace(/Keys$/, ''), def]),
  )
  const viewPaths =
    slotPathsByType(
      { $defs: schema.$defs, properties: views },
      { live: true },
    ).get('config') ?? []
  const owners = new Map<string, Set<string>>()
  const add = (owner: string, line: string) => {
    const paths = owners.get(owner) ?? new Set<string>()
    owners.set(owner, paths.add(line.split('=')[0]!))
  }
  for (const [type, lines] of slotPathsByType(schema, { live: true })) {
    if (type.endsWith('Display')) {
      for (const line of lines) {
        add(type, line)
      }
    }
  }
  for (const line of viewPaths) {
    const [view = '', ...rest] = line.split('.')
    // a view's launch keys also hold whole tracks and nested views
    if (view in views && /^(encoding|filter)\b/.test(rest.join('.'))) {
      add(view, rest.join('.'))
    }
  }
  return owners
}

// A mark layer's own settings and a row filter are members of `marks` and
// `rows`, not places a track takes the setting
const isPlaceFor = (path: string, setting: string) =>
  (path === setting || path.endsWith(`.${setting}`)) &&
  !path.includes('marks[]') &&
  path !== 'rows.filter'

const ownerCell = (owner: string) =>
  owner.endsWith('Display')
    ? `[](/docs/config/${owner.toLowerCase()})`
    : `\`${owner}\``

function settingTable(
  owners: Map<string, Set<string>>,
  setting: string,
  withMembers: boolean,
) {
  const groups = new Map<
    string,
    { path: string; members: string; owners: string[] }
  >()
  for (const [owner, paths] of [...owners].sort(([a], [b]) =>
    a.localeCompare(b, 'en'),
  )) {
    for (const path of paths) {
      if (isPlaceFor(path, setting)) {
        const members = withMembers
          ? [...paths]
              .filter(p => p.startsWith(`${path}.`))
              .map(p => p.slice(path.length + 1))
              .filter(p => !/[.[{]/.test(p))
              .sort()
              .map(p => `\`${p}\``)
              .join(', ')
          : ''
        const key = `${path} ${members}`
        const group = groups.get(key) ?? { path, members, owners: [] }
        group.owners.push(owner)
        groups.set(key, group)
      }
    }
  }
  const nested = (path: string) => Number(path !== setting)
  return markdownTable(
    ['Setting', ...(withMembers ? ['Takes'] : []), 'On'],
    [...groups.values()]
      .sort(
        (a, b) =>
          nested(a.path) - nested(b.path) || a.path.localeCompare(b.path, 'en'),
      )
      .map(({ path, members, owners }) => {
        const cells = [
          `\`${path}\``,
          ...(withMembers ? [members] : []),
          owners.map(ownerCell).join(', '),
        ]
        return `| ${cells.join(' | ')} |`
      }),
  )
}

// Which displays and views take each shared setting, and which members of it,
// read off the published config schema
export function writeSharedSettingDocs() {
  const owners = slotPathsByOwner()
  return rewriteGroupedMarkerBlocks('SHARED_SETTING', group => {
    const setting = SETTINGS[group]
    if (!setting) {
      throw new Error(`SHARED_SETTING has no group \`${group}\``)
    }
    return settingTable(owners, setting, group !== 'filter')
  }).changed
}
