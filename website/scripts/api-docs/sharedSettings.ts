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

// `rows.filter` filters rows, and a path through a list or map is a layer's
const isPlaceFor = (path: string, setting: string) =>
  (path === setting || path.endsWith(`.${setting}`)) &&
  path !== 'rows.filter' &&
  !/[[{]/.test(path)

const membersOf = (paths: string[], parent: string) =>
  paths
    .filter(path => path.startsWith(`${parent}.`))
    .map(path => path.slice(parent.length + 1))
    .filter(member => !/[.[{]/.test(member))
    .map(member => `\`${member}\``)
    .join(', ')

function settingTable(
  byType: Map<string, Set<string>>,
  setting: string,
  withMembers: boolean,
) {
  const rows = [...byType]
    .filter(([type]) => type.endsWith('Display'))
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .flatMap(([type, lines]) => {
      const paths = [...new Set([...lines].map(l => l.replace(/=.*/, '')))]
      return paths
        .filter(path => isPlaceFor(path, setting))
        .sort((a, b) => a.length - b.length)
        .map(path => {
          const cells = [
            `[](/docs/config/${type.toLowerCase()})`,
            `\`${path}\``,
            ...(withMembers ? [membersOf(paths, path)] : []),
          ]
          return `| ${cells.join(' | ')} |`
        })
    })
  return markdownTable(
    ['Display', 'Setting', ...(withMembers ? ['Takes'] : [])],
    rows,
  )
}

// Which displays take each shared setting, and which members of it
export function writeSharedSettingDocs() {
  const byType = slotPathsByType(
    JSON.parse(fs.readFileSync(schemaJsonPath(), 'utf8')),
    { live: true },
  )
  return rewriteGroupedMarkerBlocks('SHARED_SETTING', group => {
    const setting = SETTINGS[group]
    if (!setting) {
      throw new Error(`SHARED_SETTING has no group \`${group}\``)
    }
    return settingTable(byType, setting, group !== 'filter')
  }).changed
}
