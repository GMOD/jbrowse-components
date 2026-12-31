import { CIGAR_D, CIGAR_I, CIGAR_M, CIGAR_X } from '@jbrowse/cigar-utils'
import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { testAssembly } from '@jbrowse/display-test-utils'
import { SyntenyFeature, clipFeatureToRegion } from '@jbrowse/synteny-core'
import { autorun, when } from 'mobx'

import { liftAlignmentOps, multiWayFeaturesOf } from './MultiWayGetFeatures.ts'
import { SPLIT_AT_GAP_BP } from './layoutMultiWay.ts'
import { keyRowsOf } from './legend.ts'
import { ANCHOR_RULE_KEY } from './multiwayGeometry.ts'
import { createDisplayWithSession, indelRecords } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { Feature } from '@jbrowse/core/util'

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
    { graph: true, width: 800, lines: 2 },
    { graph: false, width: 700, lines: 2 },
    { graph: true, width: 440, lines: 3 },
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

  // two lanes on ctgA, `anchored` where the source states each against volvox
  async function twoLanes(anchored: boolean, width = 800) {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
      geneTracks: [],
    })
    display.lgv.setWidth(width)
    await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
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
    if (anchored) {
      display.setAdapterHeader({
        adapterConfig: display.adapterConfig,
        value: { anchorAssemblyName: 'volvox' },
      })
    }
    await when(() => display.rowFrames.get('volvox_ins') !== undefined, {
      timeout: 5000,
    })
    return display
  }

  test('open with the anchor’s line where lanes are read against it, and never where they join their neighbours', async () => {
    const star = await twoLanes(true)
    expect(star.rowsVsAnchor).toBe(true)
    expect(labels(star)[0]).toBe('volvox, above each lane')
    const chain = await twoLanes(false)
    expect(chain.rowsVsAnchor).toBe(false)
    expect(labels(chain).filter(l => l.includes('each lane'))).toEqual([])
  })

  test('have room for the anchor’s line, whether or not it is drawn', async () => {
    const star = await twoLanes(true, 600)
    const { keyRows } = star
    expect(keyRows).toBe((await twoLanes(false, 600)).keyRows + 1)
    expect(keyRows).toBeGreaterThanOrEqual(
      keyRowsOf(labels(star), star.canvasWidthPx - 16),
    )
    // the one lane left stands under the anchor's own, with no line between
    star.setSelectedLanes(['volvox_random'])
    expect(labels(star)).not.toContain('volvox, above each lane')
    expect(star.keyRows).toBe(keyRows)
  })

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

const NO_CORNERS = { bp1: [-1], bp2: [-1], bp3: [-1], bp4: [-1] }

describe('over records read a window at a time', () => {
  function record(
    cg: string,
    id = 'r1',
    at = 0,
    mateAt = at,
    mateRef = 'ctgB',
  ) {
    const bp = (ops: string) =>
      [...cg.matchAll(/(\d+)([MID])/g)]
        .filter(([, , op]) => ops.includes(op!))
        .reduce((sum, [, length]) => sum + Number(length), 0)
    return new SyntenyFeature({
      uniqueId: id,
      refName: 'ctgA',
      start: at,
      end: at + bp('MD'),
      strand: 1,
      assemblyName: 'volvox',
      CIGAR: cg,
      mate: {
        assemblyName: 'volvox_random',
        refName: mateRef,
        start: mateAt,
        end: mateAt + bp('MI'),
      },
    })
  }

  async function displayOver(
    records: Feature[],
    { start, end }: { start: number; end: number },
    laneField: 'assembly' | 'refName' | 'piece' = 'assembly',
    /** sees the display with its header, before a record lands */
    watch?: (display: MultiWaySyntenyDisplayModel) => void,
    /** a source declaring that its records join walks through shared nodes */
    graph = false,
  ) {
    let release = () => {}
    const watched = new Promise<void>(resolve => {
      release = resolve
    })
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
      geneTracks: [],
      laneField,
      ...(graph ? { syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' } } : {}),
      rpc: async (name, args) => {
        if (name === 'CoreGetInfo') {
          return { anchorAssemblyName: 'volvox', lanesReadAgainstAnchor: true }
        }
        await (watch ? watched : undefined)
        return name === 'MultiWayGetFeatures'
          ? multiWayFeaturesOf(
              liftAlignmentOps(
                (args.regions as { start: number; end: number }[]).flatMap(
                  window =>
                    records.flatMap(r =>
                      clipFeatureToRegion(r, window, SPLIT_AT_GAP_BP, true),
                    ),
                ),
              ),
            )
          : []
      },
    })
    const view = display.lgv
    view.setDisplayedRegions([
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 60_000 },
    ])
    view.setNewView((end - start) / 800, (start * 800) / (end - start))
    view.settleCoarseBlocks()
    await when(() => display.rowsVsAnchor && display.ribbonIndels === 'full', {
      timeout: 8000,
    })
    watch?.(display)
    release()
    await when(() => display.svgReady && display.features.length > 0, {
      timeout: 8000,
    })
    return display
  }

  const shownOn = (display: Awaited<ReturnType<typeof displayOver>>) => ({
    frames: [...display.rowFrames],
    headers: display.laneHeaderRows.map(({ y: _y, ...row }) => row),
    indels: display.laneStack.lanes.map(({ assemblyName, frame }) =>
      frame
        ? [
            display.laneOpenings(assemblyName, frame.refName, frame.flipped),
            display.laneChanges(assemblyName, frame.refName, frame.flipped),
          ]
        : [],
    ),
  })

  test('a lane stands, and says of itself, what it did before its record stated the skip at its end', async () => {
    const view = { start: 18_000, end: 24_000 }
    const cut = await displayOver([record('20000M')], view)
    const stated = await displayOver([record('20000M30000D')], view)
    expect(cut.paintedIndels).toEqual([])
    expect(
      stated.paintedIndels.map(({ op, mate }) => [op, mate.start]),
    ).toEqual([['D', 20_000]])
    expect(stated.ribbonInk.indels).toBeGreaterThan(0)
    expect(shownOn(stated)).toEqual(shownOn(cut))
  })

  test('nothing is listed between the records landing and the lanes deciding on them', async () => {
    // the skip crosses the screen, and a second record puts the lane there
    const states: {
      placed: boolean
      decided: boolean
      drawn: number
      listed: number
    }[] = []
    let stop = () => {}
    const display = await displayOver(
      [record('20000M30000D5000M'), record('3000M', 'r2', 23_000, 100_000)],
      { start: 21_500, end: 27_500 },
      'assembly',
      watched => {
        stop = autorun(() => {
          states.push({
            placed: watched.rowFrames.get('volvox_random') !== undefined,
            decided: watched.lanesDecided,
            drawn: watched.ribbonGeometry.indels.length,
            listed: watched.paintedIndels.length,
          })
        })
      },
    )
    stop()
    expect(states.at(-1)).toEqual({
      placed: true,
      decided: true,
      drawn: 0,
      listed: 0,
    })
    // with no place yet the lane is drawn a skip from edge to edge
    expect(states.filter(({ drawn }) => drawn > 0)).toEqual([
      { placed: false, decided: false, drawn: 1, listed: 0 },
    ])
  })

  test('the shapes are still listed once two settled lanes change places', async () => {
    const other = new SyntenyFeature({
      ...record('6000M12000D5000M', 'r2').toJSON(),
      mate: {
        assemblyName: 'volvox_ins',
        refName: 'ctgC',
        start: 0,
        end: 11_000,
      },
    })
    const display = await displayOver([record('5000M3000D15000M'), other], {
      start: 0,
      end: 25_000,
    })
    const listed = () => display.paintedIndels.map(({ lane }) => lane).sort()
    expect(listed()).toEqual(['volvox_ins', 'volvox_random'])
    display.moveLanes([...display.rowAssemblies].reverse())
    await when(() => display.svgReady, { timeout: 8000 })
    expect(display.lanesDecided).toBe(true)
    expect(listed()).toEqual(['volvox_ins', 'volvox_random'])
  })

  test('a lane held where it is lists its shapes, though the view would place it anew', async () => {
    const display = await displayOver([record('5000M3000D15000M')], {
      start: 0,
      end: 25_000,
    })
    display.setLanesFrozen(true)
    display.nudgeLane('volvox_random', 30)
    const nudged = display.laneDecisions.get('volvox_random')
    display.lgv.horizontalScroll(20)
    display.lgv.settleCoarseBlocks()
    await when(() => display.svgReady, { timeout: 8000 })
    expect(display.laneDecisionsFrom).toBeDefined()
    expect(display.laneDecisions.get('volvox_random')).toEqual(nudged)
    expect(display.lanesDecided).toBe(true)
    expect(display.paintedIndels).toHaveLength(1)
  })

  test('an op cut out between two runs is painted on a lane per copy and a lane per piece', async () => {
    for (const [laneField, lane] of [
      ['refName', '{volvox_random}ctgB'],
      ['piece', '{volvox_random}ctgB[0]'],
    ] as const) {
      const display = await displayOver(
        [record('20000M12000D20000M')],
        { start: 0, end: 60_000 },
        laneField,
      )
      expect(
        display.paintedIndels.map(({ op, lane, anchor }) => [
          op,
          lane,
          anchor.start,
          anchor.end,
        ]),
      ).toEqual([['D', lane, 20_000, 32_000]])
    }
  })

  test('a graph’s skip is painted on no lane that has the stretch in another record: a genome’s on any contig, a contig’s on its own', async () => {
    const skips = record('20000M12000D20000M')
    const lanesPainted = async (
      other: Feature,
      laneField: 'assembly' | 'refName' | 'piece',
    ) => {
      const display = await displayOver(
        [skips, other],
        { start: 0, end: 60_000 },
        laneField,
        undefined,
        true,
      )
      return display.paintedIndels.map(({ op, lane }) => [op, lane])
    }
    const onAnother = record('30000M', 'r2', 10_000, 0, 'ctgC')
    expect(await lanesPainted(onAnother, 'assembly')).toEqual([])
    expect(await lanesPainted(onAnother, 'refName')).toEqual([
      ['D', '{volvox_random}ctgB'],
    ])
    expect(await lanesPainted(onAnother, 'piece')).toEqual([
      ['D', '{volvox_random}ctgB[0]'],
    ])
    // a second pass 100 kb on is on the contig's lane, and in the one piece
    const again = record('30000M', 'r2', 10_000, 100_000)
    expect(await lanesPainted(again, 'refName')).toEqual([])
    expect(await lanesPainted(again, 'piece')).toEqual([])
    const far = record('30000M', 'r2', 10_000, 5_000_000)
    expect(await lanesPainted(far, 'refName')).toEqual([])
    expect(await lanesPainted(far, 'piece')).toEqual([
      ['D', '{volvox_random}ctgB[0]'],
    ])
  })

  test('a screen inside a skip whose ends the window holds, or one of them, is painted across a lane with no place', async () => {
    // 6 kb of view in the 12 kb, and in 30 kb the window reaches one end of
    for (const cg of ['20000M12000D20000M', '20000M30000D5000M']) {
      const display = await displayOver([record(cg)], {
        start: 21_500,
        end: 27_500,
      })
      expect(display.rowFrames.get('volvox_random')).toBeUndefined()
      expect(display.paintedIndels.map(({ op }) => op)).toEqual(['D'])
      expect(display.ribbonInk.indels).toBeGreaterThan(0)
      const cell = display.ribbonGeometry.cells.get('indels:0')
      const { bp1, bp2, bp3, bp4 } =
        cell?.kind === 'ribbons' ? cell.data : NO_CORNERS
      expect(bp1[0]).toBeLessThanOrEqual(0)
      expect(bp2[0]).toBeGreaterThanOrEqual(display.canvasWidthPx)
      expect([bp4[0], bp3[0]]).toEqual([bp1[0], bp2[0]])
    }
  })
})
