import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { testAssembly } from '@jbrowse/display-test-utils'
import { when } from 'mobx'

import { ANCHOR_RULE_KEY } from './multiwayGeometry.ts'
import { createDisplayWithSession, indelRecords } from './testEnv.ts'

async function displayOn({
  lanesReadAgainstAnchor,
  displayName,
}: { lanesReadAgainstAnchor?: boolean; displayName?: string } = {}) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [],
    ...(displayName
      ? {
          assemblyOf: (name: string) => ({
            ...testAssembly(),
            ...(name === 'volvox' ? { displayName } : {}),
          }),
        }
      : {}),
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  const { features, ops } = indelRecords()
  display.setFeatures(features, undefined, undefined, ops)
  display.setAdapterHeader({
    adapterConfig: display.adapterConfig,
    value: {
      anchorAssemblyName: 'volvox',
      ...(lanesReadAgainstAnchor ? { lanesReadAgainstAnchor } : {}),
    },
  })
  await when(() => display.rowFrames.get('volvox_random') !== undefined, {
    timeout: 5000,
  })
  return display
}

test('unset, the indels paint only for a source whose header asks for lanes against the anchor', async () => {
  const asked = await displayOn({ lanesReadAgainstAnchor: true })
  expect(asked.paintedIndels.map(({ op, lane }) => [op, lane])).toEqual([
    ['D', 'volvox_random'],
    ['I', 'volvox_random'],
  ])
  const star = await displayOn()
  expect(star.rowsVsAnchor).toBe(true)
  expect(star.ribbonIndels).toBe('matches')
  expect(star.paintedIndels).toEqual([])
  expect([...star.ribbonGeometry.cells.keys()]).toEqual(['ribbons:0'])
})

test('ribbons.indels sets the drawing on either source', async () => {
  const star = await displayOn()
  setConf(star, ['ribbons', 'indels', 'encoding', 'opacity', 'value'], 1)
  expect(star.paintedIndels).toHaveLength(2)
  const asked = await displayOn({ lanesReadAgainstAnchor: true })
  setConf(asked, ['ribbons', 'indels', 'encoding', 'opacity', 'value'], 0)
  expect(asked.paintedIndels).toEqual([])
  setConf(asked, ['ribbons', 'indels', 'show'], false)
  expect(asked.ribbonIndels).toBe('off')
})

test('a gap the fetch states in the lane’s assembly leaves the indel on it blank', async () => {
  const display = await displayOn({ lanesReadAgainstAnchor: true })
  const { features, ops } = indelRecords()
  display.setFeatures(
    features,
    undefined,
    undefined,
    ops,
    [],
    [
      {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 200,
        end: 200,
        n: 100,
        anchor: { refName: 'ctgA', start: 200, end: 250 },
      },
    ],
  )
  expect(display.paintedIndels.map(({ op }) => op)).toEqual(['I'])
})

test('axis.show takes the ticks off the anchor’s line as off the lanes', async () => {
  const display = await displayOn()
  // a second lane, since the line is drawn under each lane but the last
  display.setFeatures(
    ['volvox_random', 'volvox_ins'].map(
      assemblyName =>
        new SimpleFeature({
          uniqueId: assemblyName,
          refName: 'ctgA',
          start: 100,
          end: 700,
          strand: 1,
          mate: { assemblyName, refName: 'ctgB', start: 100, end: 700 },
        }),
    ),
  )
  const drawn = () => {
    const cell = display.anchorRule!.cells.get(ANCHOR_RULE_KEY)
    return cell?.kind === 'glyphs'
      ? [cell.data.lineYs.length, cell.data.rectYs.length]
      : []
  }
  const [lines, ticks] = drawn()
  expect(lines).toBeGreaterThan(0)
  expect(ticks).toBeGreaterThan(0)
  display.setShowLaneTicks(false)
  expect(drawn()).toEqual([lines, 0])
})

test('the vs badge reads the anchor’s display name', async () => {
  const display = await displayOn({ displayName: 'Volvox (v1)' })
  expect(display.laneHeaderRows.map(row => row.against)).toEqual([
    undefined,
    'Volvox (v1)',
  ])
})
