import fs from 'node:fs'
import path from 'node:path'

import { SimpleFeature, getSession } from '@jbrowse/core/util'
import { testAssembly } from '@jbrowse/display-test-utils'
import { destroy } from '@jbrowse/mobx-state-tree'
import { autorun, observable, runInAction, when } from 'mobx'

import { readSpansOf, withinRead } from './laneRead.ts'
import {
  DEFAULT_LANE_COUNT,
  MIN_LANE_PITCH,
  buildLanes,
  geneLabelRowPx,
  laneContentHeight,
  laneGeometry,
  MORE_LANES_NOTICE_PX,
  defaultLaneCount,
  lanePitchFloor,
  lanesAtFloor,
} from './laneStack.ts'
import { groupFeatures, rowFrameX } from './layoutMultiWay.ts'
import { createDisplay, createDisplayWithSession } from './testEnv.ts'

import type { BuildLanesOpts } from './laneStack.ts'
import type { LaneSegment, RowFrame, Span } from './layoutMultiWay.ts'
import type { AssemblyDescription } from '@jbrowse/core/PluginManager'
import type { TestAssembly } from '@jbrowse/display-test-utils'

const WIDTH = 800
const HEIGHT = 240

function pairFeature(name: string, start: number, end: number) {
  return new SimpleFeature({
    uniqueId: `${name}-peach`,
    refName: 'chr1',
    start,
    end,
    strand: 1,
    name,
    assemblyName: 'grape',
    mate: {
      assemblyName: 'peach',
      refName: 'Pp1',
      start: start + 1000,
      end: end + 1000,
      name: `p-${name}`,
    },
  })
}

const groups = groupFeatures([
  pairFeature('g1', 100, 200),
  pairFeature('g2', 300, 400),
])

const peachFrame: RowFrame = {
  refName: 'Pp1',
  min: 1000,
  max: 2000,
  flipped: false,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
  fitMin: 1100,
  fitMax: 1400,
}

// stands in for the view's axisSpan: a clipping linear map over chr1:0-1000
const axisSpanOf = (refName: string, start: number, end: number) =>
  refName === 'chr1'
    ? ([
        (Math.min(Math.max(start, 0), 1000) / 1000) * WIDTH,
        (Math.min(Math.max(end, 0), 1000) / 1000) * WIDTH,
      ] as Span)
    : undefined

function stack(overrides: Partial<BuildLanesOpts> = {}) {
  const assemblyNames = overrides.assemblyNames ?? ['grape', 'peach']
  return buildLanes({
    assemblyNames,
    groups,
    anchorSpans: new Map(
      groups.map(g => [
        g.key,
        axisSpanOf('chr1', g.anchor.start, g.anchor.end)!,
      ]),
    ),
    rowFrames: new Map([['peach', peachFrame]]),
    axisSpanOf,
    axisSegmentsOf: (refName: string, start: number, end: number) => {
      const span = axisSpanOf(refName, start, end)
      return span ? [{ start, end, px: span }] : []
    },
    anchorBpPerPx: 1,
    anchorRegionSpans: [axisSpanOf('chr1', 0, 1000)!],
    contigOf: () => undefined,
    refNameAliasOf: () => undefined,
    width: WIDTH,
    geometry: laneGeometry(HEIGHT, assemblyNames.length),
    ...overrides,
  })
}

test('the anchor lane is the top one, on the view axis rather than a frame', () => {
  const { lanes } = stack()
  expect(lanes.map(l => l.assemblyName)).toEqual(['grape', 'peach'])
  expect(lanes.map(l => l.isAnchor)).toEqual([true, false])
  expect(lanes[0]!.frame).toBeUndefined()
  expect(lanes[1]!.frame).toBe(peachFrame)
  expect(lanes[0]!.glyphTop).toBeLessThan(lanes[1]!.glyphTop)
})

test('the anchor lane cuts an interval where the view shows it in pieces', () => {
  const pieces: LaneSegment[] = [
    { start: 0, end: 200, px: [0, 100] },
    { start: 400, end: 500, px: [100, 150] },
  ]
  const [anchor] = stack({ axisSegmentsOf: () => pieces }).lanes
  expect(anchor!.segmentsOf('chr1', 0, 500)).toEqual(pieces)
  expect(anchor!.spansOf('chr1', 0, 500)).toEqual([
    [0, 100],
    [100, 150],
  ])
})

test('each lane places the groups in its own coordinates', () => {
  const [anchor, peach] = stack().lanes
  // the anchor lane draws where the view draws: 100-200bp of chr1:0-1000 in 800px
  expect(anchor!.placements.get('g1')?.spans).toEqual([[80, 160]])
  // the mate lane draws through its frame: Pp1:1100-1200 of a 1000bp frame
  expect(peach!.placements.get('g1')?.spans).toEqual([[80, 160]])
  expect([...peach!.placements.keys()]).toEqual(['g1', 'g2'])
})

test('a mate lane with no frame gets a lane and no spans', () => {
  const { lanes } = stack({ rowFrames: new Map() })
  expect(lanes).toHaveLength(2)
  expect(lanes[1]!.frame).toBeUndefined()
  expect(lanes[1]!.placements.size).toBe(0)
  expect(lanes[1]!.spanOf('Pp1', 1100, 1200)).toBeUndefined()
})

describe('the map a lane answers intervals with', () => {
  test('clips on the anchor lane rather than dropping a straddler', () => {
    const [anchor] = stack().lanes
    expect(anchor!.spanOf('chr1', 900, 1500)).toEqual([720, WIDTH])
    expect(anchor!.spanOf('Pp1', 100, 200)).toBeUndefined()
  })

  test('clips a mate lane a screen past its frame, and answers nothing off its contig', () => {
    const [, peach] = stack().lanes
    expect(peach!.spanOf('Pp1', 1900, 3500)).toEqual([720, 2 * WIDTH])
    expect(peach!.spanOf('Pp1', 2250, 3500)).toEqual([1000, 2 * WIDTH])
    expect(peach!.spanOf('Pp1', 3100, 4000)).toBeUndefined()
    expect(peach!.spanOf('Pp2', 1100, 1200)).toBeUndefined()
  })

  test('goes through the lane assembly own alias table', () => {
    const [, peach] = stack({
      refNameAliasOf: name =>
        name === 'peach'
          ? refName => (refName === 'CM1.2' ? 'Pp1' : refName)
          : undefined,
    }).lanes
    expect(peach!.spanOf('CM1.2', 1100, 1200)).toEqual([80, 160])
    expect(peach!.canon('CM1.2')).toBe('Pp1')
  })

  test('passes a refName through for an assembly the session does not hold', () => {
    const [, peach] = stack().lanes
    expect(peach!.canon('Pp1')).toBe('Pp1')
    expect(peach!.spanOf('Pp1', 1100, 1200)).toEqual([80, 160])
  })
})

describe('the baseline', () => {
  const DIVIDER = [[-WIDTH, 2 * WIDTH]]
  const pp1 = (_assemblyName: string, refName: string) =>
    refName === 'Pp1' ? { start: 0, end: 1750 } : undefined

  test('a mate lane draws its line only to its contig end', () => {
    expect(stack({ contigOf: pp1 }).lanes[1]!.baseline).toEqual([[-WIDTH, 600]])
    const flipped = stack({
      contigOf: pp1,
      rowFrames: new Map([['peach', { ...peachFrame, flipped: true }]]),
    })
    expect(flipped.lanes[1]!.baseline).toEqual([[200, 2 * WIDTH]])
  })

  test('a frame reaching below 0 starts the line at 0', () => {
    const { lanes } = stack({
      contigOf: () => ({ start: 0, end: 5000 }),
      rowFrames: new Map([['peach', { ...peachFrame, min: -200, max: 800 }]]),
    })
    expect(lanes[1]!.baseline).toEqual([[160, 2 * WIDTH]])
  })

  test('the contig is looked up by its canonical name', () => {
    const asked: string[] = []
    const { lanes } = stack({
      refNameAliasOf: name =>
        name === 'peach'
          ? refName => (refName === 'Pp1' ? 'peach_chr1' : refName)
          : undefined,
      contigOf: (assemblyName, refName) => {
        asked.push(`${assemblyName}:${refName}`)
        return refName === 'peach_chr1' ? { start: 0, end: 1750 } : undefined
      },
    })
    expect(asked).toEqual(['peach:peach_chr1'])
    expect(lanes[1]!.baseline).toEqual([[-WIDTH, 600]])
  })

  test('a lane whose records state what was read draws its line and genes over that alone', () => {
    const read = (name: string, start: number, end: number) =>
      new SimpleFeature({
        uniqueId: `${name}-read`,
        refName: 'chr1',
        start,
        end,
        strand: 1,
        assemblyName: 'grape',
        readStart: 1100,
        readEnd: 1250,
        mate: {
          assemblyName: 'peach',
          refName: 'Pp1',
          start: start + 1000,
          end: end + 1000,
        },
      })
    const readGroups = groupFeatures([
      read('r1', 100, 150),
      read('r2', 200, 250),
    ])
    const lane = stack({
      groups: readGroups,
      anchorSpans: new Map(),
      contigOf: pp1,
    }).lanes[1]!
    expect(lane.read).toEqual([{ start: 1100, end: 1250 }])
    expect(lane.baseline).toEqual([[80, 200]])
    expect(readSpansOf(lane, 'Pp1', 1200, 1600)).toEqual([[160, 200]])
    expect(withinRead(lane, 'Pp1', 1200, 1600)).toEqual({
      start: 1200,
      end: 1250,
    })
    expect(withinRead(lane, 'Pp1', 1300, 1400)).toBeUndefined()
  })

  test('a lane with no contig to measure keeps the divider', () => {
    expect(stack().lanes[1]!.baseline).toEqual(DIVIDER)
    expect(
      stack({ contigOf: pp1, rowFrames: new Map() }).lanes[1]!.baseline,
    ).toEqual(DIVIDER)
  })

  test('the anchor lane draws its displayed regions, clipped', () => {
    const { lanes } = stack({
      anchorRegionSpans: [
        [-3000, -900],
        [300, -100],
        [300, 5000],
      ],
      contigOf: pp1,
    })
    expect(lanes[0]!.baseline).toEqual([
      [-100, 300],
      [300, 2 * WIDTH],
    ])
  })

  describe('through the display', () => {
    const CONTIG_END = 50_000

    async function framedDisplay(
      mate: string,
      opts: Parameters<typeof createDisplayWithSession>[0] = {},
    ) {
      const { display } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', mate],
        ...opts,
      })
      return frameDisplay(display, mate)
    }

    async function frameDisplay(
      display: ReturnType<typeof createDisplay>,
      mate: string,
    ) {
      await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
      display.setFeatures(
        [0, 1, 2, 3].map(
          i =>
            new SimpleFeature({
              uniqueId: `g${i}`,
              name: `g${i}`,
              refName: 'ctgA',
              start: 50 + 100 * i,
              end: 110 + 100 * i,
              strand: 1,
              mate: {
                assemblyName: mate,
                refName: 'ctgA',
                start: 49_600 + 100 * i,
                end: 49_660 + 100 * i,
              },
            }),
        ),
      )
      await when(() => display.rowFrames.get(mate) !== undefined, {
        timeout: 5000,
      })
      const frame = display.rowFrames.get(mate)!
      expect(frame.max).toBeGreaterThan(CONTIG_END)
      // the track's width, 2px inside the view's outline
      const width = display.canvasWidthPx
      return {
        display,
        contigLine: [[-width, rowFrameX(frame, CONTIG_END, width)]],
        divider: [[-width, 2 * width]],
      }
    }

    test('a held genome’s lane is named the way the session names it', async () => {
      const { display } = await framedDisplay('volvox_random', {
        assemblyOf: name =>
          testAssembly(
            name === 'volvox_random' ? { displayName: 'Volvox (random)' } : {},
          ),
      })
      expect(display.laneStack.lanes.map(lane => lane.label)).toEqual([
        'volvox',
        'Volvox (random)',
      ])
      expect(display.laneHeaderRows[1]!.label).toMatch(/^Volvox \(random\) {2}/)
      expect(
        display.laneUniverse.find(lane => lane.name === 'volvox_random')?.label,
      ).toBe('Volvox (random)')
    })

    test('a genome the session does not hold takes the label its source declares', async () => {
      const { display } = await framedDisplay('hg002', {
        assemblyOf: () => testAssembly({ displayName: 'someone else' }),
      })
      expect(display.laneStack.lanes[1]!.label).toBe('hg002')
      display.setAdapterHeader({
        adapterConfig: display.adapterConfig,
        value: { lanes: [{ name: 'hg002', label: 'HG002 (son)' }] },
      })
      expect(display.laneStack.lanes[1]!.label).toBe('HG002 (son)')
    })

    test('a held genome draws its lane to the contig end', async () => {
      const { display, contigLine } = await framedDisplay('volvox_random')
      expect(display.laneStack.lanes[1]!.baseline).toEqual(contigLine)
    })

    test('a genome the session does not hold keeps the divider', async () => {
      const { display, divider } = await framedDisplay('hg002')
      expect(display.laneStack.lanes[1]!.baseline).toEqual(divider)
    })

    test('a genome the session does not hold is never asked of the assembly manager', async () => {
      const asked: string[] = []
      const { display } = await framedDisplay('hg002', {
        assemblyOf: name => {
          asked.push(name)
          return testAssembly()
        },
      })
      expect(display.laneStack.lanes).toHaveLength(2)
      expect(asked).not.toContain('hg002')
    })

    const HG002 = { name: 'hg002', displayName: 'HG002' }

    async function describedDisplay(
      opts: Parameters<typeof createDisplayWithSession>[0] = {},
    ) {
      const { display } = await framedDisplay('hg002', {
        describeAssemblies: () => ({
          hg002: {
            assembly: HG002,
            geneAdapter: { type: 'DescribedGenesAdapter' },
          },
        }),
        ...opts,
      })
      await when(() => display.holdsAssembly('hg002'), { timeout: 5000 })
      return display
    }

    test('a plugin describes the lanes whose genome the session lacks in one batch, and the lane is held as a temporary assembly', async () => {
      const batches: string[][] = []
      const rpcCalls: Record<string, unknown>[] = []
      const display = await describedDisplay({
        describeAssemblies: names => {
          batches.push(names)
          return {
            hg002: {
              assembly: HG002,
              geneAdapter: { type: 'DescribedGenesAdapter' },
            },
          }
        },
        rpc: async (name, args) => {
          if (name === 'MultiWayGetLaneGenes') {
            rpcCalls.push(args)
          }
          return []
        },
      })
      const session = getSession(display)
      expect(session.temporaryAssemblies).toEqual([HG002])
      expect(display.laneLabel('hg002')).toBe('HG002')
      const described = () =>
        rpcCalls.find(
          args =>
            (args.adapterConfig as { type?: string }).type ===
            'DescribedGenesAdapter',
        )
      for (let i = 0; i < 400 && !described(); i++) {
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      expect(described()?.regions).toEqual([
        expect.objectContaining({ assemblyName: 'hg002', refName: 'ctgA' }),
      ])
      expect(batches).toEqual([['hg002']])
    })

    test("a described lane's gene fetch is keyed on its adapter, so a changed description refetches", async () => {
      const display = await describedDisplay()
      const key = () =>
        display.laneGenesFetchSpecs.find(spec => spec.lane === 'hg002')?.key
      const before = key()
      expect(before).toBeDefined()
      display.endDescribingLanes(['hg002'], {
        hg002: { assembly: HG002, geneAdapter: { type: 'OtherGenesAdapter' } },
      })
      expect(key()).not.toEqual(before)
    })

    test('a description still out holds readiness, and one that lands after the deadline still labels the lane', async () => {
      let answer: (
        value: Record<string, AssemblyDescription>,
      ) => void = () => {}
      const { display } = await framedDisplay('hg002', {
        describeAssemblies: () =>
          new Promise(resolve => {
            answer = resolve
          }),
      })
      await when(() => display.lanesBeingDescribed.size > 0, { timeout: 5000 })
      expect(display.awaitingDependentData).toBe(true)
      expect(display.dataSuperseded).toBe(true)
      display.endDescribingLanes(['hg002'], {})
      expect(display.awaitingDependentData).toBe(false)
      answer({ hg002: { assembly: HG002 } })
      await when(() => display.laneLabel('hg002') === 'HG002', {
        timeout: 5000,
      })
    })

    test('a reload asks again about a lane that got no description', async () => {
      const batches: string[][] = []
      const { display } = await framedDisplay('hg002', {
        describeAssemblies: names => {
          batches.push(names)
          return {}
        },
      })
      await when(
        () => batches.length === 1 && display.lanesBeingDescribed.size === 0,
        { timeout: 5000 },
      )
      display.reload()
      await when(() => batches.length === 2, { timeout: 5000 })
      expect(batches).toEqual([['hg002'], ['hg002']])
    })

    test('a lane a restored session holds only temporarily is described again, for its gene adapter', async () => {
      const batches: string[][] = []
      const { display, session } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', 'hg002'],
        describeAssemblies: names => {
          batches.push(names)
          return {}
        },
      })
      session.addTemporaryAssembly(HG002)
      await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
      display.setFeatures([
        new SimpleFeature({
          uniqueId: 'g0',
          name: 'g0',
          refName: 'ctgA',
          start: 50,
          end: 110,
          strand: 1,
          mate: { assemblyName: 'hg002', refName: 'ctgA', start: 0, end: 60 },
        }),
      ])
      await when(() => batches.length === 1, { timeout: 5000 })
      expect(batches).toEqual([['hg002']])
    })

    test('"Open in new view" hands the genome back, so its hub can connect it, and the display does not hold it again', async () => {
      const display = await describedDisplay()
      const session = getSession(display)
      display.openInNewView('hg002', 'ctgA:1-100')
      expect(session.temporaryAssemblies).toEqual([])
      await new Promise(resolve => setTimeout(resolve, 50))
      expect(session.temporaryAssemblies).toEqual([])
      expect(display.holdsAssembly('hg002')).toBe(false)
    })

    test('"Open in new view" that fails to open holds the genome again', async () => {
      const { display, session } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', 'hg002'],
        describeAssemblies: () => ({
          hg002: {
            assembly: HG002,
            geneAdapter: { type: 'DescribedGenesAdapter' },
          },
        }),
      })
      await frameDisplay(display, 'hg002')
      await when(() => display.holdsAssembly('hg002'), { timeout: 5000 })
      const failing = {
        id: `${display.id}-mate-hg002`,
        navToLocString: () => Promise.reject(new Error('no such view')),
      }
      session.views.push(failing)
      display.openInNewView('hg002', 'ctgA:1-100')
      expect(session.temporaryAssemblies).toEqual([])
      await when(() => display.holdsAssembly('hg002'), { timeout: 5000 })
      expect(session.temporaryAssemblies).toEqual([HG002])
      expect(display.laneAssemblyConfs.has('hg002')).toBe(true)
    })

    test('a session torn down with the display in it goes quietly', async () => {
      const display = await describedDisplay()
      const session = getSession(display)
      const error = jest.spyOn(console, 'error').mockImplementation(() => {})
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      expect(() => {
        destroy(session)
      }).not.toThrow()
      expect(error).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
      error.mockRestore()
      warn.mockRestore()
    })

    test('the display gives its temporary assemblies back when it goes', async () => {
      const display = await describedDisplay()
      const session = getSession(display)
      const track = display.lgv.tracks[0]!
      display.lgv.hideTrack(track.configuration.trackId)
      expect(session.temporaryAssemblies).toEqual([])
    })

    test('the display leaves a temporary assembly its view was re-anchored on', async () => {
      const display = await describedDisplay()
      const session = getSession(display)
      const view = display.lgv
      session.views.push(view)
      view.setDisplayedRegions([
        { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'hg002' },
      ])
      view.hideTrack(view.tracks[0]!.configuration.trackId)
      expect(session.temporaryAssemblies).toEqual([HG002])
    })

    test('two displays sharing a lane keep its temporary assembly until the last one goes', async () => {
      const { displays, session } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', 'hg002'],
        copies: 2,
        describeAssemblies: () => ({ hg002: { assembly: HG002 } }),
      })
      for (const display of displays) {
        await frameDisplay(display, 'hg002')
        await when(() => display.laneAssemblyConfs.has('hg002'), {
          timeout: 5000,
        })
      }
      const view = displays[0]!.lgv
      const [held] = session.temporaryAssemblies
      expect(held).toEqual(HG002)
      view.hideTrack('multiway_track')
      expect(session.temporaryAssemblies).toEqual([held])
      expect(session.temporaryAssemblies[0]).toBe(held)
      view.hideTrack('multiway_track')
      expect(session.temporaryAssemblies).toEqual([])
    })

    test('"Open in new view" on one of two displays sharing a lane leaves the other holding it', async () => {
      const { displays, session } = createDisplayWithSession({
        trackAssemblyNames: ['volvox', 'hg002'],
        copies: 2,
        describeAssemblies: () => ({ hg002: { assembly: HG002 } }),
      })
      for (const display of displays) {
        await frameDisplay(display, 'hg002')
        await when(() => display.laneAssemblyConfs.has('hg002'), {
          timeout: 5000,
        })
      }
      const [held] = session.temporaryAssemblies
      displays[0]!.openInNewView('hg002', 'ctgA:1-100')
      expect(session.temporaryAssemblies[0]).toBe(held)
      const view = displays[0]!.lgv
      view.hideTrack('multiway_track')
      expect(session.temporaryAssemblies[0]).toBe(held)
      view.hideTrack('multiway_track')
      expect(session.temporaryAssemblies).toEqual([])
    })

    test('a genome still loading keeps the divider until its load redraws the lane', async () => {
      const loaded = observable.box(false)
      const assembly = testAssembly()
      const loading: TestAssembly = {
        ...assembly,
        get regions() {
          return loaded.get() ? assembly.regions : undefined
        },
        get refNameToIndex() {
          return loaded.get() ? assembly.refNameToIndex : undefined
        },
      }
      const { display, contigLine, divider } = await framedDisplay(
        'volvox_random',
        {
          assemblyOf: name =>
            name === 'volvox_random' ? loading : testAssembly(),
        },
      )
      const baselines: Span[][] = []
      const dispose = autorun(() => {
        baselines.push(display.laneStack.lanes[1]!.baseline)
      })
      expect(baselines.at(-1)).toEqual(divider)
      runInAction(() => {
        loaded.set(true)
      })
      expect(baselines.at(-1)).toEqual(contigLine)
      dispose()
    })

    test('the anchor lane draws the displayed slice of its contig', () => {
      const display = createDisplay()
      expect(display.laneStack.lanes[0]!.baseline).toEqual([[0, 1000]])
      display.lgv.setDisplayedRegions([
        { refName: 'ctgA', start: 0, end: 300, assemblyName: 'volvox' },
        {
          refName: 'ctgA',
          start: 500,
          end: 800,
          assemblyName: 'volvox',
          reversed: true,
        },
      ])
      const px = (bp: number) => Math.round(bp / display.lgv.bpPerPx)
      expect(display.laneStack.lanes[0]!.baseline).toEqual([
        [0, px(300)],
        [px(300), px(600)],
      ])
    })
  })
})

describe('lane geometry', () => {
  const gutter = ({ rows, glyphHeight }: ReturnType<typeof laneGeometry>) =>
    rows[1]!.glyphTop - rows[0]!.glyphTop - glyphHeight - 12 - 12

  test('split strands, normal gene rows once the gutter is as tall as the glyph', () => {
    const roomy = laneGeometry(9 * 68, 9, { geneLabelPx: 12 })
    expect(roomy.strandRows).toBe(true)
    expect(roomy.glyphHeight).toBe(22)
    expect(gutter(roomy)).toBeGreaterThanOrEqual(roomy.glyphHeight)
  })

  test('split strands, compact gene rows short of that', () => {
    const tight = laneGeometry(9 * 68 - 1, 9, { geneLabelPx: 12 })
    expect(tight.strandRows).toBe(true)
    expect(tight.glyphHeight).toBe(14)
    expect(laneGeometry(600, 9, { geneLabelPx: 12 }).glyphHeight).toBe(14)
  })

  test('split strands, the compact rows squeeze toward the pitch floor', () => {
    const squeezed = laneGeometry(9 * 43, 9, { geneLabelPx: 12 })
    expect(squeezed.strandRows).toBe(true)
    expect(squeezed.glyphHeight).toBe(13)
  })

  test('split strands, a lane at the pitch floor draws one row', () => {
    const floor = laneGeometry(10 * MIN_LANE_PITCH, 10)
    expect(floor.strandRows).toBe(false)
    expect(floor.glyphHeight).toBe(5)
  })

  test('the bands below the anchor tile without gaps', () => {
    const { rows } = laneGeometry(240, 4)
    for (const [row, band] of rows.entries()) {
      if (row > 0) {
        expect(band.bandStart).toBeCloseTo(rows[row - 1]!.bandEnd, 6)
        expect(band.bandStart).toBeLessThan(band.bandTop)
      }
    }
    expect(rows.at(-1)!.bandEnd).toBe(240)
  })

  test('every lane fits inside the stack, at any lane count', () => {
    for (const rowCount of [1, 2, 5, 12]) {
      const { glyphHeight, contentHeight, rows } = laneGeometry(240, rowCount)
      expect(rows).toHaveLength(rowCount)
      expect(rows[0]!.bandTop).toBeGreaterThanOrEqual(0)
      expect(rows.at(-1)!.glyphTop + glyphHeight).toBeLessThanOrEqual(
        contentHeight,
      )
    }
  })

  test('the pitch floor engages exactly where a lane falls under it', () => {
    expect(laneGeometry(10 * MIN_LANE_PITCH, 10).contentHeight).toBe(
      10 * MIN_LANE_PITCH,
    )
    expect(laneGeometry(10 * MIN_LANE_PITCH - 1, 10).contentHeight).toBe(
      10 * MIN_LANE_PITCH,
    )
    expect(laneContentHeight(240, 2)).toBe(240)
    expect(laneContentHeight(240, 20)).toBe(20 * MIN_LANE_PITCH)
  })

  test('below the floor the rows tile the fixed-pitch stack, not the track', () => {
    const { rows, contentHeight } = laneGeometry(240, 20)
    expect(contentHeight).toBe(20 * MIN_LANE_PITCH)
    expect(rows.at(-1)!.bandEnd).toBe(contentHeight)
    for (const [row, band] of rows.entries()) {
      if (row > 0) {
        expect(band.bandStart).toBeCloseTo(rows[row - 1]!.bandEnd, 6)
      }
    }
  })

  test('layer bands sit between the header and the glyphs, inside the tiled band', () => {
    const layerPx = 26
    const { rows, bandHeight, glyphHeight } = laneGeometry(600, 4, {
      geneLabelPx: 12,
      layerPx,
    })
    for (const [row, band] of rows.entries()) {
      expect(band.layerTop).toBe(band.glyphTop - layerPx)
      expect(band.bandTop).toBe(band.layerTop - 12)
      expect(band.bandStart).toBeLessThanOrEqual(band.bandTop)
      if (row > 0) {
        expect(band.bandStart).toBeCloseTo(rows[row - 1]!.bandEnd, 6)
        expect(band.bandTop).toBeGreaterThan(
          rows[row - 1]!.glyphTop + glyphHeight + 12,
        )
      }
    }
    expect(bandHeight).toBe(12 + layerPx + glyphHeight + 12)
  })

  test('the pitch floor makes room for the layer bands', () => {
    expect(laneContentHeight(240, 20, { geneLabelPx: 12, layerPx: 26 })).toBe(
      20 * (MIN_LANE_PITCH + 12 + 26),
    )
    expect(
      laneGeometry(240, 20, { geneLabelPx: 12, layerPx: 26 }).glyphHeight,
    ).toBe(laneGeometry(240, 20, { geneLabelPx: 12 }).glyphHeight)
  })
})

test('names on the gene row take the header line off every lane', () => {
  const chrome = { geneLabelPx: 12, inlineLaneNames: true }
  expect(laneContentHeight(0, 44, { geneLabelPx: 12 })).toBe(44 * 34)
  expect(laneContentHeight(0, 44, chrome)).toBe(44 * 22)
  const { rows, glyphHeight } = laneGeometry(0, 44, chrome)
  expect(rows[3]!.bandTop).toBe(rows[3]!.glyphTop)
  // the top lane's name is taller than its 5 px genes and still starts at 0
  expect(glyphHeight).toBe(5)
  expect(rows[0]!.glyphTop).toBe(4)
})

test('every checked-in multiway demo sizes its track to the whole stack', () => {
  for (const demo of [
    'ecoli_orthologs',
    'primate_orthologs',
    'hprc',
    'hprc_multiway',
    'hg38_vertebrates',
  ]) {
    const config = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, `../../../../demos/${demo}/config.json`),
        'utf8',
      ),
    ) as {
      tracks: {
        assemblyNames: string[]
        displays?: {
          type: string
          height?: number
          showGeneLabels?: boolean
        }[]
      }[]
    }
    for (const track of config.tracks) {
      for (const display of track.displays ?? []) {
        if (display.type === 'MultiWaySyntenyDisplay' && display.height) {
          expect(
            laneContentHeight(display.height, track.assemblyNames.length, {
              geneLabelPx: geneLabelRowPx(display.showGeneLabels ?? true),
            }),
          ).toBe(display.height)
        }
      }
    }
  }
})

describe('the lanes a stack with no lanes kept draws', () => {
  const labels = { geneLabelPx: geneLabelRowPx(true) }
  const floor = lanePitchFloor(labels)

  test('every lane where they all fit at the floor pitch, or number no more than the default', () => {
    expect(defaultLaneCount(240, 5, labels)).toBe(5)
    expect(defaultLaneCount(240, DEFAULT_LANE_COUNT, labels)).toBe(
      DEFAULT_LANE_COUNT,
    )
    expect(defaultLaneCount(1500, 43, labels)).toBe(43)
  })

  test('past that, as many as fit unscrolled above the notice, up to the default', () => {
    const count = defaultLaneCount(240, 20, labels)
    expect(count).toBeLessThanOrEqual(DEFAULT_LANE_COUNT)
    expect((count + 1) * floor).toBeLessThanOrEqual(240 - MORE_LANES_NOTICE_PX)
    expect((count + 2) * floor).toBeGreaterThan(240 - MORE_LANES_NOTICE_PX)
  })

  test('or more, where more fit at twice the floor pitch', () => {
    const count = defaultLaneCount(900, 33, labels)
    expect(count).toBe(
      Math.floor((900 - MORE_LANES_NOTICE_PX) / (2 * floor)) - 1,
    )
    expect(count).toBeGreaterThan(DEFAULT_LANE_COUNT)
  })

  test('rows press to the floor once they would divide the height below it', () => {
    expect(lanesAtFloor(10 * floor, 10, labels)).toBe(false)
    expect(lanesAtFloor(10 * floor, 11, labels)).toBe(true)
  })
})
