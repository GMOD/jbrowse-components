import { CIGAR_D, CIGAR_I, CIGAR_M, CIGAR_X } from '@jbrowse/cigar-utils'
import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { testAssembly } from '@jbrowse/display-test-utils'
import { when } from 'mobx'

import { keyRowsOf } from './legend.ts'
import { ANCHOR_RULE_KEY } from './multiwayGeometry.ts'
import { createDisplayWithSession, indelRecords } from './testEnv.ts'

async function displayOn({
  lanesReadAgainstAnchor,
  displayName,
  laneField,
  lane = 'volvox_random',
  graph = false,
  width = 800,
  records = indelRecords(),
}: {
  lanesReadAgainstAnchor?: boolean
  displayName?: string
  laneField?: 'refName' | 'piece'
  /** a lane that draws once the records are laid out */
  lane?: string
  /** a source declaring that its records join walks through shared nodes */
  graph?: boolean
  width?: number
  records?: ReturnType<typeof indelRecords>
} = {}) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [],
    ...(laneField ? { laneField } : {}),
    ...(graph ? { syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' } } : {}),
    ...(displayName
      ? {
          assemblyOf: (name: string) => ({
            ...testAssembly(),
            ...(name === 'volvox' ? { displayName } : {}),
          }),
        }
      : {}),
  })
  display.lgv.setWidth(width)
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(records.features, undefined, undefined, records.ops)
  display.setAdapterHeader({
    adapterConfig: display.adapterConfig,
    value: {
      anchorAssemblyName: 'volvox',
      ...(lanesReadAgainstAnchor ? { lanesReadAgainstAnchor } : {}),
    },
  })
  await when(() => display.rowFrames.get(lane) !== undefined, {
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

test('a lane per copy and a lane per piece paint their own record’s', async () => {
  const painted = async (laneField: 'refName' | 'piece', lane: string) => {
    const display = await displayOn({
      lanesReadAgainstAnchor: true,
      laneField,
      lane,
    })
    return display.paintedIndels.map(({ op, lane, mate }) => [
      op,
      lane,
      mate.assemblyName,
    ])
  }
  const copy = '{volvox_random}ctgB'
  expect(await painted('refName', copy)).toEqual([
    ['D', copy, 'volvox_random'],
    ['I', copy, 'volvox_random'],
  ])
  const piece = '{volvox_random}ctgB[100]'
  expect(await painted('piece', piece)).toEqual([
    ['D', piece, 'volvox_random'],
    ['I', piece, 'volvox_random'],
  ])
})

describe('the key’s lines', () => {
  // a deletion, a mismatch and an insertion, and a run the other way
  function everyMark() {
    const op = (length: number, code: number) => (length << 4) | code
    const record = (uniqueId: string, at: number, bp: number, strand: number) =>
      new SimpleFeature({
        uniqueId,
        refName: 'ctgA',
        start: at,
        end: at + bp,
        strand,
        mate: {
          assemblyName: 'volvox_random',
          refName: 'ctgB',
          start: at,
          end: at + bp,
        },
      })
    return {
      features: [record('walk', 0, 330, 1), record('turned', 350, 80, -1)],
      ops: new Map([
        [
          'walk',
          Uint32Array.of(
            op(100, CIGAR_M),
            op(30, CIGAR_D),
            op(50, CIGAR_M),
            op(20, CIGAR_X),
            op(50, CIGAR_M),
            op(30, CIGAR_I),
            op(80, CIGAR_M),
          ),
        ],
        ['turned', Uint32Array.of(op(80, CIGAR_M))],
      ]),
    }
  }
  const labels = (display: Awaited<ReturnType<typeof displayOn>>) =>
    display.keyRowScales.flatMap(scale =>
      scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
    )

  test.each([
    { graph: true, width: 700, lines: 2 },
    { graph: false, width: 600, lines: 2 },
    { graph: true, width: 400, lines: 3 },
  ])(
    'hold every entry, graph source $graph at $width px',
    async ({ graph, width, lines }) => {
      const display = await displayOn({
        lanesReadAgainstAnchor: graph,
        graph,
        width,
        records: everyMark(),
      })
      const without = display.keyRows
      setConf(display, ['ribbons', 'indels', 'encoding', 'opacity', 'value'], 1)
      const shown = labels(display)
      expect(shown).toEqual(
        expect.arrayContaining(
          graph
            ? ['Skips part of volvox', 'Adds sequence']
            : ['deletion', 'insertion'],
        ),
      )
      expect(shown.length).toBeGreaterThan(4)
      expect(display.keyRows).toBe(lines)
      expect(display.keyRows).toBeGreaterThanOrEqual(
        keyRowsOf(shown, display.canvasWidthPx - 16),
      )
      if (!graph) {
        expect(without).toBeLessThan(lines)
      }
    },
  )

  test('are as many whether or not an indel is on screen', async () => {
    const display = await displayOn({
      lanesReadAgainstAnchor: true,
      graph: true,
      records: everyMark(),
    })
    const { keyRows } = display
    expect(labels(display)).toContain('Adds sequence')
    const { features } = everyMark()
    display.setFeatures(features)
    expect(labels(display)).not.toContain('Adds sequence')
    expect(display.keyRows).toBe(keyRows)
  })
})
