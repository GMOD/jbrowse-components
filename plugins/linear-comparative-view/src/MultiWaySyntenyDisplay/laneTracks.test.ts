import { createElement } from 'react'

import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { encodeFeatures } from '@jbrowse/core/util/markEncoding'
import { layerColorScale } from '@jbrowse/plugin-marks'
import { makeBpMapper } from '@jbrowse/render-core/canvas2dUtils'
import { render } from '@testing-library/react'
import { autorun, when } from 'mobx'

import LaneStripNotes from './components/LaneStripNotes.tsx'
import LaneTrackTooltip from './components/LaneTrackTooltip.tsx'
import { laneGeometry } from './laneStack.ts'
import { laneStackOn } from './laneStage.ts'
import {
  hitIndexedRegion,
  laneMarkEntriesOf,
  laneTrackBlockSpan,
  laneTrackBpPerPx,
  laneTrackCellsOf,
  laneTrackPlacementsOf,
  WIDEST_RANGE_TEXT,
  laneStripNotices,
  laneStripTroublesOf,
  laneTrackFetchSpecsOf,
  laneTrackRangeText,
  laneTrackScalesOf,
  laneTrackSourcesOf,
  laneTracksPx,
  layerBandTops,
  visibleBpOf,
} from './laneTracks.ts'
import {
  frameSegments,
  mergeContiguousRegions,
  rowFrameX,
} from './layoutMultiWay.ts'
import { multiwayBlock } from './multiwayMarks.ts'
import { drawnPx, screenMapOf } from './multiwayRenderTypes.ts'
import { createDisplay, createDisplayWithSession } from './testEnv.ts'

import type { Lane } from './laneStack.ts'
import type {
  HeldLaneTrack,
  LaneTrackFetchSpec,
  LaneTrackGate,
  LaneTrackScaleSetting,
} from './laneTracks.ts'
import type { RowFrame, Span } from './layoutMultiWay.ts'
import type { LaneMap } from './multiwayRenderTypes.ts'
import type {
  EncodedChannels,
  LayerRequest,
} from '@jbrowse/core/util/markEncoding'

const WIDTH = 1000

function frameOf(flipped: boolean): RowFrame {
  return {
    refName: 'chr11',
    min: 69_000_000,
    max: 69_300_000,
    flipped,
    fitMin: 69_000_000,
    fitMax: 69_300_000,
    alsoOn: [],
    alsoOnMore: 0,
    alsoAt: [],
  }
}

describe('a lane track block', () => {
  const start = 68_900_000
  const end = 69_500_000
  const maps: [string, LaneMap][] = [
    ['settled', { scale: 1, offset: 0 }],
    ['moving', { scale: 1.7, offset: -240 }],
    ['mirroring', { scale: -0.4, offset: 700 }],
  ]
  for (const flipped of [false, true]) {
    for (const [name, map] of maps) {
      test(`puts a bp where the lane draws it: ${flipped ? 'flipped' : 'forward'}, ${name}, panned`, () => {
        const frame = frameOf(flipped)
        const drag = -310
        const block = laneTrackBlockSpan(
          [rowFrameX(frame, start, WIDTH), rowFrameX(frame, end, WIDTH)],
          screenMapOf(
            {
              laneMaps: new Map([[0, map]]),
              viewMap: { scale: 1, offset: drag },
            },
            0,
          ),
        )
        expect(block.screenStartPx).toBeLessThan(block.screenEndPx)
        for (const bp of [start, 69_000_000, 69_123_456, end]) {
          expect(makeBpMapper({ ...block, start, end })(bp)).toBeCloseTo(
            drawnPx(map, rowFrameX(frame, bp, WIDTH)) + drag,
            6,
          )
        }
      })
    }
  }

  test('covers the canvas after a pan, since the fetched region reaches past the frame', () => {
    const frame = frameOf(false)
    const block = laneTrackBlockSpan(
      [rowFrameX(frame, start, WIDTH), rowFrameX(frame, end, WIDTH)],
      { scale: 1, offset: 200 },
    )
    expect(block.screenStartPx).toBeLessThanOrEqual(0)
    expect(block.screenEndPx).toBeGreaterThanOrEqual(WIDTH)
  })
})

// one value per bp from 0, and a `row` lane where `rows` is given
function channelsOf(values: number[], rows?: number[]): EncodedChannels {
  return {
    count: values.length,
    skipped: 0,
    x: Uint32Array.from(values, (_, i) => i),
    x2: Uint32Array.from(values, (_, i) => i + 1),
    y: new Float32Array(values),
    color: 0xff000000,
    row: rows && Uint32Array.from(rows),
    yMin: Math.min(...values),
    yMax: Math.max(...values),
  }
}

function held(layer: number, ...values: number[][]): HeldLaneTrack {
  return {
    key: '',
    assemblyName: 'a',
    layer,
    region: { assemblyName: 'a', refName: 'chr1', start: 0, end: 1 },
    channels: values.map(v => channelsOf(v)),
  }
}

function laneAt(assemblyName: string, overrides: Partial<Lane> = {}): Lane {
  return {
    assemblyName,
    label: assemblyName,
    isAnchor: false,
    frame: undefined,
    placements: new Map(),
    spanOf: () => undefined,
    pointOf: () => undefined,
    turned: () => false,
    spansOf: () => [],
    segmentsOf: () => [],
    bpPerPx: 1,
    canon: refName => refName,
    baseline: [],
    glyphTop: 0,
    bandTop: 0,
    layerTop: 0,
    bandStart: 0,
    bandEnd: 0,
    ...overrides,
  }
}

describe('laneTrackPlacementsOf', () => {
  const onAxis: Span = [10, 20]
  const inputs = {
    lanes: [
      laneAt('a', {
        isAnchor: true,
        layerTop: 100,
        segmentsOf: (_refName, start, end) => [{ start, end, px: onAxis }],
      }),
      laneAt('b', { layerTop: 200 }),
    ],
    heights: [10, 6],
    held: new Map([
      ['s0', held(0, [1])],
      ['s1', held(1, [1])],
    ]),
  }

  test('an anchor payload takes the axis span, in its layer’s band', () => {
    const [first, second] = laneTrackPlacementsOf(inputs)
    expect(first).toMatchObject({
      specLane: 's0',
      row: 0,
      top: 100,
      height: 10,
      segments: [{ start: 0, end: 1, px: onAxis }],
    })
    expect(second).toMatchObject({ specLane: 's1', top: 112, height: 6 })
  })

  test('a payload whose layer has no height, or whose lane is gone, is left out', () => {
    const stray = new Map([
      ['layer', held(5, [1])],
      ['lane', { ...held(0, [1]), assemblyName: 'gone' }],
    ])
    expect(laneTrackPlacementsOf({ ...inputs, held: stray })).toEqual([])
  })

  test('a payload its lane places none of is left out', () => {
    const mate = { ...held(0, [1]), assemblyName: 'b' }
    const region = { ...mate.region, refName: 'chr11', start: 69_100_000 }
    const payload = new Map([
      ['m', { ...mate, region: { ...region, end: 69_200_000 } }],
    ])
    expect(laneTrackPlacementsOf({ ...inputs, held: payload })).toEqual([])
    const framed = {
      ...inputs,
      held: payload,
      lanes: [
        inputs.lanes[0]!,
        laneAt('b', {
          segmentsOf: (_refName, start, end) =>
            frameSegments(frameOf(false), start, end, WIDTH),
        }),
      ],
    }
    const [placed] = laneTrackPlacementsOf(framed)
    expect(placed!.row).toBe(1)
    expect(placed!.segments[0]).toMatchObject({
      start: 69_100_000,
      end: 69_200_000,
    })
  })

  // one payload spans abutting displayed regions, which the fetch merges
  test.each([
    {
      name: 'reversed',
      regions: [
        [0, 100, false],
        [100, 200, true],
        [200, 300, false],
      ],
      drawn: [
        { start: 0, end: 100, px: [0, 100] },
        { start: 100, end: 200, px: [200, 100] },
        { start: 200, end: 300, px: [200, 300] },
      ],
    },
    {
      name: 'swapped',
      regions: [
        [100, 200, false],
        [0, 100, false],
      ],
      drawn: [
        { start: 100, end: 200, px: [0, 100] },
        { start: 0, end: 100, px: [100, 200] },
      ],
    },
  ] as const)(
    'an anchor payload over $name abutting regions draws a piece in each',
    ({ regions, drawn }) => {
      const displayedRegions = regions.map(([start, end, reversed]) => ({
        assemblyName: 'a',
        refName: 'chr1',
        start,
        end,
        reversed,
      }))
      const { lanes } = laneStackOn(
        {
          layout: { displayedRegions, bpPerPx: 1, offsetPx: 0 },
          originPx: 0,
          width: WIDTH,
          canon: refName => refName,
        },
        {
          assemblyNames: ['a'],
          groups: [],
          rowFrames: new Map(),
          contigOf: () => undefined,
          refNameAliasOf: () => undefined,
          geometry: laneGeometry(100, 1),
        },
      )
      const [region, ...rest] = mergeContiguousRegions(displayedRegions)
      expect(rest).toEqual([])
      const placed = laneTrackPlacementsOf({
        lanes,
        heights: [10],
        held: new Map([['s0', { ...held(0, [1]), region: region! }]]),
      })
      expect(placed.map(p => p.segments)).toEqual([drawn])
    },
  )
})

// a lane's whole payload placed across 0..1000 stack px
function placementOf(
  payload: HeldLaneTrack,
  pieces = 1,
  specLane = `${payload.assemblyName}:${payload.layer}`,
) {
  const end = payload.channels[0]?.count ?? 1
  return {
    specLane,
    held: payload,
    row: 2,
    top: 5,
    height: 10,
    segments: Array.from({ length: pieces }, (_, i) => ({
      start: (i * end) / pieces,
      end: ((i + 1) * end) / pieces,
      px: [(1000 * i) / pieces, (1000 * (i + 1)) / pieces] as Span,
    })),
  }
}

const twoEntries = laneMarkEntriesOf([
  { marks: [markOf('bar'), markOf('line')] },
  { marks: [markOf('rect', { maxBpPerPx: 50 })] },
])

function markOf(type: string, extra: Record<string, unknown> = {}) {
  const display = createDisplay()
  setConf(display, 'laneTracks', [
    {
      marks: [
        {
          mark: type,
          encoding: type === 'rect' ? {} : { y: 'score' },
          ...extra,
        },
      ],
    },
  ])
  return display.configuration.laneTracks[0]!.marks[0]!
}

const drawInputs = {
  marks: twoEntries,
  coloredLayersOf: (payload: HeldLaneTrack) => payload.channels,
  bpPerPxOf: () => 10,
}

describe('laneTrackCellsOf', () => {
  test('each piece between a lane’s holes is its own layer, sharing one cell', () => {
    const { cells, layers } = laneTrackCellsOf({
      ...drawInputs,
      placements: [placementOf(held(0, [1, 2, 3], [1, 2, 3]), 2, 's')],
    })
    expect(layers.map(l => l.key)).toEqual(['laneTrack:s', 'laneTrack:s:1'])
    expect([...cells.keys()]).toEqual(['laneTrack:s', 'laneTrack:s:1'])
    expect(cells.get('laneTrack:s')).toBe(cells.get('laneTrack:s:1'))
    expect(layers[1]).toMatchObject({
      row: 2,
      top: 5,
      height: 10,
      entry: 0,
      start: 1.5,
      end: 3,
      px: [500, 1000],
    })
  })

  test('a payload’s layers sit at their flat mark indices, so entries never share a pass', () => {
    const { cells } = laneTrackCellsOf({
      ...drawInputs,
      placements: [
        placementOf(held(0, [1], [2])),
        placementOf({ ...held(1, [3]), assemblyName: 'b' }),
      ],
    })
    const [first, second] = [...cells.values()].map(cell =>
      cell.kind === 'laneTrack' ? cell.data.layers : [],
    )
    expect(first!.map(layer => layer.y?.[0])).toEqual([1, 2])
    expect(second!.length).toBe(3)
    expect(second![2]!.y?.[0]).toBe(3)
    expect(0 in second! || 1 in second!).toBe(false)
  })

  test('a mark outside its zoom range at the lane’s zoom is left out of the cell', () => {
    const payload = held(1, [3])
    const cellAt = (bpPerPx: number) =>
      laneTrackCellsOf({
        ...drawInputs,
        bpPerPxOf: () => bpPerPx,
        placements: [placementOf(payload)],
      })
        .cells.values()
        .next().value
    const near = cellAt(10)
    expect(near?.kind === 'laneTrack' && near.data.layers[2]).toBeTruthy()
    const far = cellAt(100)
    expect(far?.kind === 'laneTrack' && far.data.layers[2]).toBeUndefined()
  })

  test('is one cell per payload while what it draws holds, so a settle uploads nothing', () => {
    const payload = held(0, [1, 2], [3, 4])
    const cellOf = () =>
      laneTrackCellsOf({ ...drawInputs, placements: [placementOf(payload)] })
        .cells.values()
        .next().value
    const cell = cellOf()
    expect(cellOf()).toBe(cell)
    const recolored = payload.channels.map(c => ({ ...c, color: 0xff0000ff }))
    expect(
      laneTrackCellsOf({
        ...drawInputs,
        coloredLayersOf: () => recolored,
        placements: [placementOf(payload)],
      })
        .cells.values()
        .next().value,
    ).not.toBe(cell)
  })
})

// the schema's defaults: a 0.99 fence, from zero, nothing pinned
const DEFAULT_SCALE: LaneTrackScaleSetting = {
  type: 'linear',
  domainMin: undefined,
  domainMax: undefined,
  zero: true,
  fenceQuantile: 0.99,
  constant: 0,
  origin: 0,
}

describe('the shared scale', () => {
  const scalesOf = (
    placements: ReturnType<typeof placementOf>[],
    visiblePx: readonly [number, number] = [0, 1000],
    setting: Partial<LaneTrackScaleSetting> = {},
  ) =>
    laneTrackScalesOf({
      ...drawInputs,
      placements,
      settings: [{ ...DEFAULT_SCALE, ...setting }, DEFAULT_SCALE],
      visiblePx,
    })

  test('is the union over every lane, from zero where a bar grows', () => {
    const [scale] = scalesOf([
      placementOf(held(0, [40, 45], [40, 45])),
      placementOf({ ...held(0, [35, 60], [35, 60]), assemblyName: 'b' }),
    ])
    expect(scale!.domain).toEqual([0, 60])
  })

  test("clips one lane's outliers rather than letting them set every lane's scale", () => {
    const typical = Array.from({ length: 400 }, (_, i) => 40 + (i % 21))
    const [scale] = scalesOf([
      placementOf(held(0, typical, typical)),
      placementOf({ ...held(0, [7, 600], [7, 600]), assemblyName: 'b' }),
    ])
    expect(scale!.domain![1]).toBeLessThan(600)
  })

  test('cuts an outlier on a symlog scale through its constant', () => {
    const values = [...Array.from({ length: 99 }, () => 2), 1000]
    const topAt = (constant: number) =>
      scalesOf([placementOf(held(0, values, values))], undefined, {
        type: 'symlog',
        constant,
      })[0]!.domain![1]
    expect(topAt(0)).toBe(70)
    expect(topAt(0.1)).toBe(45)
  })

  test('folds only the bp each lane shows', () => {
    const values = [...Array.from({ length: 50 }, () => 5), 90, 90]
    const shown = scalesOf([placementOf(held(0, values, values))], [0, 900])
    expect(shown[0]!.domain).toEqual([0, 5])
    const all = scalesOf([placementOf(held(0, values, values))])
    expect(all[0]!.domain![1]).toBeGreaterThan(5)
  })

  test('is nothing for an entry nothing has loaded', () => {
    expect(scalesOf([placementOf(held(0, [5], [5]))])[1]!.domain).toBe(
      undefined,
    )
  })

  test('counts the most rows any lane packs', () => {
    const rows = (payloadRows: number[], lane: string) => ({
      ...held(1),
      assemblyName: lane,
      channels: [channelsOf([1, 1, 1], payloadRows)],
    })
    const [, rect] = scalesOf([
      placementOf(rows([0, 1, 0], 'a')),
      placementOf(rows([0, 3, 2], 'b')),
    ])
    expect(rect!.rowCount).toBe(4)
  })
})

test('a payload builds its hit index on the first hover that reaches it, once', () => {
  const features = [1, 2].map(
    i =>
      new SimpleFeature({
        uniqueId: `p${i}`,
        refName: 'chr1',
        start: 10 * i,
        end: 10 * i + 5,
        score: i,
      }),
  )
  const layer = encodeFeatures(features, { y: 'score' }, ['y', 'index'])
  const layers: EncodedChannels[] = []
  layers[3] = layer
  const data = { layers }
  expect(layer.flatbushData).toBeDefined()
  expect('flatbush' in layer).toBe(false)
  const indexed = hitIndexedRegion(data)
  expect(Object.keys(indexed.layers)).toEqual(['3'])
  expect(indexed.layers[3]!.flatbush).toBeDefined()
  expect(hitIndexedRegion(data).layers[3]).toBe(indexed.layers[3])
})

test('the piece of a lane in view is the bp between the view’s stack px, either way round', () => {
  const segment = { start: 100, end: 200, px: [0, 1000] as Span }
  expect(visibleBpOf(segment, [250, 500])).toEqual([125, 150])
  expect(visibleBpOf({ ...segment, px: [1000, 0] }, [250, 500])).toEqual([
    150, 175,
  ])
  expect(visibleBpOf(segment, [1200, 1500])).toBeUndefined()
})

describe('an entry’s written scale', () => {
  const values = [2, 3, 4, 5]
  const scaleOf = (setting: Partial<LaneTrackScaleSetting>) =>
    laneTrackScalesOf({
      ...drawInputs,
      placements: [placementOf(held(0, values, values))],
      settings: [{ ...DEFAULT_SCALE, ...setting }, DEFAULT_SCALE],
      visiblePx: [0, 1000],
    })[0]!

  test('pins the ends it names, whatever the lanes hold', () => {
    expect(scaleOf({ domainMin: 0, domainMax: 1 }).domain).toEqual([0, 1])
    expect(scaleOf({ domainMax: 10 }).domain).toEqual([0, 10])
  })

  test('leaves zero where `zero` is off and no bar reaches it', () => {
    const lineOnly = laneMarkEntriesOf([{ marks: [markOf('line')] }])
    expect(
      laneTrackScalesOf({
        ...drawInputs,
        marks: lineOnly,
        placements: [placementOf(held(0, values))],
        settings: [{ ...DEFAULT_SCALE, zero: false }],
        visiblePx: [0, 1000],
      })[0]!.domain,
    ).toEqual([2, 5])
  })

  test('reaches the origin a bar grows from, unless a log scale cannot', () => {
    expect(scaleOf({ zero: false, origin: 10 }).domain).toEqual([2, 10])
    const log = scaleOf({ type: 'log', zero: false })
    expect(log.scaleType).toBe('log')
    expect(log.domain![0]).toBeGreaterThan(0)
  })

  test('resolves a symlog constant from the domain, as the mark display does', () => {
    expect(scaleOf({ type: 'symlog' }).symlogConstant).toBe(0.005)
    expect(scaleOf({ type: 'symlog', constant: 2 }).symlogConstant).toBe(2)
  })
})

test('what a strip cannot draw is in the notices and in plotProblems of a draft', () => {
  const { display } = createDisplayWithSession({
    geneTracks: [
      { trackId: 'volvox-scores', assemblyNames: ['volvox'] },
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
    ],
  })
  const bar = [{ mark: 'bar', encoding: { y: 'score' } }]
  const draft = {
    laneGeneTracks: ['{assembly}_genes', '{assembly}_gens'],
    laneTracks: [
      { tracks: ['{assembly}-scores'], marks: bar },
      { tracks: ['{assembly}_scores', 'volvox-score'], marks: bar },
      { name: 'GC', marks: bar },
      { fromSequence: { type: 'NoSuchAdapter' }, marks: bar },
      { fromSequence: { type: 'Gff3TabixAdapter' }, marks: bar },
      {
        tracks: ['volvox-scores'],
        marks: [{ mark: 'text' }, { mark: 'bar' }],
      },
      { height: 4, marks: bar },
    ],
  }
  const problems = display.plotProblems({ laneTracks: draft.laneTracks })
  expect(problems.map(line => line.replace(/:.*/, ''))).toEqual([
    'laneTracks.1.tracks',
    'laneTracks.1.tracks',
    'laneTracks.2.tracks',
    'laneTracks.3.fromSequence',
    'laneTracks.4.fromSequence',
    'laneTracks.5.marks.0.mark',
    'laneTracks.5 mark 1 encoding.y',
  ])
  setConf(display, 'laneTracks', draft.laneTracks)
  setConf(display, 'laneGeneTracks', draft.laneGeneTracks)
  expect(display.notices).toEqual(
    expect.arrayContaining([
      ...problems,
      "laneGeneTracks: no track's id reads {assembly}_gens with a genome's name written in",
    ]),
  )
})

test('an entry’s y is its scale alone, which takes no share, axis or rules', () => {
  const display = createDisplay()
  for (const y of [
    { scale: { share: 'depth' } },
    { axis: { title: 'GC' } },
    { rules: [0.5] },
  ]) {
    expect(() => {
      setConf(display, 'laneTracks', [{ encoding: { y } }])
    }).toThrow()
  }
})

test('an entry’s scale defaults to a 0.99 fence from zero, and its slots reach the strips', () => {
  const display = createDisplay()
  setConf(display, 'laneTracks', [
    {
      encoding: { y: { scale: { type: 'log', domainMax: 1 } } },
      origin: 0.5,
    },
    {},
  ])
  expect(display.laneTrackScaleSettings).toEqual([
    { ...DEFAULT_SCALE, type: 'log', domainMax: 1, origin: 0.5 },
    DEFAULT_SCALE,
  ])
  expect(display.laneTracksState.scales[0]).toMatchObject({
    scaleTypeY: 'log',
    origin: 0.5,
  })
  expect(() => {
    setConf(display, 'laneTracks', [
      { encoding: { y: { scale: { fence: 0.5 } } } },
    ])
  }).toThrow()
})

test('a lane reads its layer at a power of two, so a resize inside one refetches nothing', () => {
  expect(laneTrackBpPerPx(190)).toBe(256)
  expect(laneTrackBpPerPx(200)).toBe(256)
  expect(laneTrackBpPerPx(170)).toBe(128)
  expect(laneTrackBpPerPx(0.3)).toBe(0.25)
})

const GATE: LaneTrackGate = {
  configForceLoad: false,
  configuredFetchSizeLimit: 5_000_000,
  writtenFetchSizeLimit: undefined,
}

test('a strip’s byte limit is its entry’s, the one written on the adapter, or none under forceLoad', () => {
  const region = { assemblyName: 'a', refName: 'chr1', start: 0, end: 200_000 }
  const limitOf = (
    gate: Partial<LaneTrackGate> = {},
    adapterConfig: Record<string, unknown> = { type: 'BamAdapter' },
    spanBp = 100_000,
  ) =>
    laneTrackFetchSpecsOf({
      layers: [{ marks: [] }],
      gates: [{ ...GATE, ...gate }],
      sources: [new Map([['a', { source: 'reads', adapterConfig }]])],
      windows: new Map([
        ['a', { regions: [], stripRegions: [region], spanBp, bpPerPx: 1 }],
      ]),
    })[0]!.byteLimit
  const written = { fetchSizeLimit: 9_000_000 }
  expect(limitOf()).toBe(5_000_000)
  expect(limitOf({}, written)).toBe(9_000_000)
  expect(limitOf({ writtenFetchSizeLimit: 2_000_000 }, written)).toBe(2_000_000)
  expect(limitOf({ configForceLoad: true })).toBeUndefined()
  // an index's bins stop shrinking, so the gate gives twice as much
  expect(limitOf({}, undefined, 10_000)).toBe(10_000_000)
})

describe('laneStripTroublesOf', () => {
  const source = { source: 't', adapterConfig: {} }
  const named = { name: 'GC', tracks: ['t'], fromSequence: undefined }
  const trouble = (
    answers: (Partial<HeldLaneTrack> | undefined)[],
    layer: { name: string; tracks: string[]; fromSequence: unknown } = named,
    isMissing = false,
  ) =>
    laneStripTroublesOf({
      layers: [layer],
      lanes: [{ assemblyName: 'a' }],
      sources: [layer.tracks.length > 0 ? new Map([['a', source]]) : new Map()],
      specs: answers.map((_, i) => ({
        lane: `a${i}`,
        key: 'new',
        assemblyName: 'a',
        layer: 0,
        adapterConfig: {},
        region: { assemblyName: 'a', refName: 'chr1', start: 0, end: 1 },
        bpPerPx: 1,
        requests: [],
        byteLimit: undefined,
      })),
      held: new Map(
        answers.flatMap((answer, i) =>
          answer
            ? [
                [
                  `a${i}`,
                  {
                    key: 'old',
                    assemblyName: 'a',
                    layer: 0,
                    region: {
                      assemblyName: 'a',
                      refName: 'chr1',
                      start: 0,
                      end: 1,
                    },
                    channels: [],
                    ...answer,
                  },
                ] as const,
              ]
            : [],
        ),
      ),
      isMissing: () => isMissing,
    })
  const drawn = held(0, [40]).channels
  const skipped = drawn.map(channels => ({ ...channels, count: 0, skipped: 4 }))
  const refused = { refusedBytes: 7_000_000 }

  test('a genome the session lacks is said only where no strip it had still draws', () => {
    expect(trouble([], named, true)[0]!.text).toMatch(/Add this genome/)
    expect(trouble([{ channels: drawn }], named, true)).toEqual([])
  })

  test('a refusal stands until the next answer, and is written only where nothing draws', () => {
    expect(trouble([refused])[0]!.text).toMatch(/too much data/)
    const [partly] = trouble([refused, { channels: drawn }])
    expect(partly!.text).toBeUndefined()
    expect(partly!.notices.join(',')).toMatch(/fetchSizeLimit/)
    expect(trouble([refused, undefined])[0]!.text).toBeUndefined()
  })

  test('a failed region beside one that draws is a notice and no note', () => {
    const [failed] = trouble([{ error: 'no file' }, { channels: drawn }])
    expect(failed).toMatchObject({ notices: ['failed to load: no file'] })
    expect(failed!.text).toBeUndefined()
  })

  test('a mark that placed nothing is named, and the strip another mark draws stays clear', () => {
    const [both] = trouble([{ channels: [...drawn, ...skipped] }])
    expect(both!.notices).toEqual([
      'marks.1 skipped every feature: start or end missing or not a number',
    ])
    expect(both!.text).toBeUndefined()
    expect(trouble([{ channels: skipped }])[0]!.text).toMatch(
      /^Every feature skipped/,
    )
    expect(trouble([{ channels: drawn }])).toEqual([])
  })

  test('an entry with no name and no source is blank space, and a named one is a slip', () => {
    const empty = { name: '', tracks: [], fromSequence: undefined }
    expect(trouble([], empty)).toEqual([])
    expect(trouble([], { ...empty, name: 'GC' })[0]!.text).toMatch(/No track/)
  })

  test('a notice names a few lanes and counts the rest', () => {
    const lanes = ['a', 'b', 'c', 'd', 'e']
    expect(
      laneStripNotices(
        lanes.map(lane => ({ layer: 1, lane, notices: ['failed to load: x'] })),
        lane => lane.toUpperCase(),
      ),
    ).toEqual(['laneTracks.1 failed to load: x (A, B, C and 2 more)'])
  })
})

test('a range prints no wider than the room the key row keeps for it', () => {
  for (const domain of [
    [0, 0.8],
    [-12_345_678, 12_345_678],
    [0.000_001_23, 0.000_004_56],
    [-1.234e-12, 99_999.6],
    [-0.001_234, 1.5e14],
  ] as const) {
    expect(laneTrackRangeText(domain).length).toBeLessThanOrEqual(
      WIDEST_RANGE_TEXT.length,
    )
  }
  expect(laneTrackRangeText([0, 0.8123])).toBe('0–0.812')
  expect(laneTrackRangeText([0, 12_345_678])).toBe('0–1.23e7')
  expect(laneTrackRangeText(undefined)).toBe('')
})

test("a new file on a lane track's track refetches", () => {
  const region = { assemblyName: 'a', refName: 'chr1', start: 0, end: 100 }
  const keyOf = (uri: string) =>
    laneTrackFetchSpecsOf({
      layers: [{ marks: [] }],
      gates: [GATE],
      sources: laneTrackSourcesOf({
        lanes: ['a'],
        trackFor: () => ({
          trackId: 'scores',
          type: 'QuantitativeTrack',
          name: 'scores',
          adapter: { type: 'BigWigAdapter', bigWigLocation: { uri } },
        }),
        templates: [undefined],
      }),
      windows: new Map([
        ['a', { regions: [], stripRegions: [region], spanBp: 50, bpPerPx: 1 }],
      ]),
    })[0]!.key
  expect(keyOf('v2.bw')).not.toBe(keyOf('v1.bw'))
  expect(keyOf('v1.bw')).toBe(keyOf('v1.bw'))
})

test('bands stack from the lane track top, a gap apart', () => {
  expect(layerBandTops(100, [24, 10])).toEqual([100, 126])
  expect(laneTracksPx([24, 10])).toBe(38)
})

test('a commit drops held payloads its specs no longer name, so a region the view left stops drawing', () => {
  const display = createDisplay()
  const kept = held(0, [40])
  const anchor = display.anchorAssemblyName
  const spec = (lane: string) => ({ lane, key: 'k', assemblyName: 'a' })
  display.setLaneTrackData(
    new Map([
      ['a\u00000\u00000', kept],
      ['a\u00000\u00001', held(0, [90])],
    ]),
    [spec('a\u00000\u00000'), spec('a\u00000\u00001')],
    anchor,
  )
  display.setLaneTrackData(new Map(), [spec('a\u00000\u00000')], anchor)
  expect([...display.laneTrackData.held.keys()]).toEqual(['a\u00000\u00000'])
  expect(display.laneTrackData.held.get('a\u00000\u00000')).toBe(kept)
})

describe('a template layer', () => {
  async function templateDisplay(
    adapter: Record<string, unknown>,
    {
      mate = 'volvox_random',
      tracks = [],
      ...opts
    }: Parameters<typeof createDisplayWithSession>[0] & {
      mate?: string
      tracks?: string[]
    } = {},
  ) {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', mate],
      rpc: async name =>
        name === 'CoreGetEncodedLayers' ? { layers: [] } : [],
      ...opts,
    })
    setConf(display, 'laneTracks', [
      {
        name: 'GC',
        fromSequence: adapter,
        tracks,
        marks: [{ mark: 'bar', encoding: { y: 'score' } }],
      },
    ])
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
              start: 1600 + 100 * i,
              end: 1660 + 100 * i,
            },
          }),
      ),
    )
    await when(() => display.rowFrames.get(mate) !== undefined, {
      timeout: 5000,
    })
    return display
  }

  const reads = (display: { laneTracksFetchSpecs: LaneTrackFetchSpec[] }) =>
    display.laneTracksFetchSpecs.map(spec => ({
      lane: spec.assemblyName,
      type: spec.adapterConfig.type,
      regionAssembly: spec.region.assemblyName,
    }))

  const GC = { type: 'TestSequenceScoreAdapter' }

  test('every held lane reads it through its own genome', async () => {
    const display = await templateDisplay(GC)
    expect(reads(display)).toEqual([
      {
        lane: 'volvox',
        type: 'TestSequenceScoreAdapter',
        regionAssembly: 'volvox',
      },
      {
        lane: 'volvox_random',
        type: 'TestSequenceScoreAdapter',
        regionAssembly: 'volvox_random',
      },
    ])
  })

  test('a lane its `tracks` names reads that track instead', async () => {
    const display = await templateDisplay(GC, {
      geneTracks: [
        { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
        { trackId: 'random_scores', assemblyNames: ['volvox_random'] },
      ],
      tracks: ['random_scores'],
    })
    expect(reads(display).map(read => [read.lane, read.type])).toEqual([
      ['volvox', 'TestSequenceScoreAdapter'],
      ['volvox_random', 'Gff3TabixAdapter'],
    ])
  })

  test('an `{assembly}` entry names each lane the track spelt with its genome, and a plain id outranks it', async () => {
    const geneTracks = [
      { trackId: 'volvox-scores', assemblyNames: ['volvox'] },
      { trackId: 'volvox_random-scores', assemblyNames: ['volvox_random'] },
      { trackId: 'volvox_random-other', assemblyNames: ['volvox_random'] },
    ]
    const sourcesOf = (display: {
      laneTrackSources: Map<string, { source: string }>[]
    }) =>
      Object.fromEntries(
        [...display.laneTrackSources[0]!].map(([lane, { source }]) => [
          lane,
          source,
        ]),
      )
    expect(
      sourcesOf(
        await templateDisplay(GC, {
          geneTracks,
          tracks: ['{assembly}-scores'],
        }),
      ),
    ).toEqual({
      volvox: 'volvox-scores',
      volvox_random: 'volvox_random-scores',
    })
    expect(
      sourcesOf(
        await templateDisplay(GC, {
          geneTracks,
          tracks: ['{assembly}-scores', 'volvox_random-other'],
        }),
      ),
    ).toEqual({
      volvox: 'volvox-scores',
      volvox_random: 'volvox_random-other',
    })
  })

  test.each(['Gff3TabixAdapter', 'TestReferenceReadingAdapter'])(
    'a %s computes nothing from a sequence, so no lane reads it',
    async type => {
      const display = await templateDisplay({ type })
      expect(reads(display)).toEqual([])
      expect(display.configNotices.join(',')).toMatch(
        `${type} computes nothing from a sequence`,
      )
    },
  )

  test('a lane with no track says so in its own band, and the lanes with one stay clear', async () => {
    const display = await templateDisplay(
      {},
      {
        geneTracks: [
          { trackId: 'volvox-scores', assemblyNames: ['volvox'] },
          { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
        ],
        tracks: ['{assembly}-scores'],
      },
    )
    expect(display.laneStripNotes.map(({ key, text }) => [key, text])).toEqual([
      ['0:volvox_random', 'No track for this genome'],
    ])
    // a track of a few genomes is no mistake
    expect(display.notices.join(',')).not.toMatch(/No track/)
    setConf(display.configuration.laneTracks[0]!, 'height', 5)
    expect(display.laneStripNotes).toEqual([])
  })

  test('a lane whose genome the session lacks reads it once its temporary assembly is held', async () => {
    const display = await templateDisplay(GC, { mate: 'hg002' })
    expect(reads(display).map(read => read.lane)).toEqual(['volvox'])
    await when(() => display.laneStripNotes.length > 0, { timeout: 5000 })
    expect(display.laneStripNotes.map(({ key, text }) => [key, text])).toEqual([
      ['0:hg002', 'Add this genome as an assembly to draw this strip'],
    ])
    display.endDescribingLanes([], {
      hg002: { assembly: { name: 'hg002' } },
    })
    await when(() => display.holdsAssembly('hg002'), { timeout: 5000 })
    expect(reads(display).map(read => read.lane)).toEqual(['volvox', 'hg002'])
  })

  test('the anchor reads regions that abut as the one stretch they are', async () => {
    const display = await templateDisplay(GC)
    const regionsOver = (spans: [number, number][]) => {
      display.lgv.setDisplayedRegions(
        spans.map(([start, end]) => ({
          refName: 'ctgA',
          start,
          end,
          assemblyName: 'volvox',
        })),
      )
      display.lgv.showAllRegions()
      return display.anchorStripRegions.map(({ start, end }) => [start, end])
    }
    expect(regionsOver([[0, 10_000]])).toEqual([[0, 10_000]])
    expect(
      regionsOver([
        [0, 5_000],
        [5_000, 10_000],
      ]),
    ).toEqual([[0, 10_000]])
    expect(
      regionsOver([
        [0, 2_000],
        [8_000, 10_000],
      ]),
    ).toEqual([
      [0, 2_000],
      [8_000, 10_000],
    ])
  })

  test('a strip asks however far out the view is, and the byte gate answers', async () => {
    const display = await templateDisplay(GC)
    display.lgv.setDisplayedRegions([
      { refName: 'ctgA', start: 0, end: 10_000_000, assemblyName: 'volvox' },
    ])
    display.lgv.showAllRegions()
    const [anchor] = display.laneTracksFetchSpecs
    expect(anchor).toMatchObject({
      assemblyName: 'volvox',
      byteLimit: 6_000_000,
    })
  })

  // The worker reads no color a lane track's mark declares, so the bars take
  // it from the display's stamp, and an edit repaints what is held.
  test("a layer's bars paint its mark's color, and a recolor refetches nothing", async () => {
    const scores = [1, 2, 3].map(
      i =>
        new SimpleFeature({
          uniqueId: `s${i}`,
          refName: 'ctgA',
          start: 100 * i,
          end: 100 * i + 50,
          score: i,
        }),
    )
    const display = await templateDisplay(GC, {
      rpc: async (name, args) =>
        name === 'CoreGetEncodedLayers'
          ? {
              layers: (args.layers as LayerRequest[]).map(l =>
                encodeFeatures(scores, l.encoding, l.lanes),
              ),
            }
          : [],
    })
    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { value: 'red' },
    })
    await when(() => display.laneTrackCells.cells.size > 0, { timeout: 5000 })
    const barColors = () =>
      [...display.laneTrackCells.cells.values()].map(cell =>
        cell.kind === 'laneTrack' ? cell.data.layers[0]?.color : undefined,
      )
    expect(new Set(barColors())).toEqual(new Set([cssColorToABGR('red')]))
    const keys = display.laneTracksFetchSpecs.map(spec => spec.key)

    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { value: 'green' },
    })

    expect(display.laneTracksFetchSpecs.map(spec => spec.key)).toEqual(keys)
    expect(new Set(barColors())).toEqual(new Set([cssColorToABGR('green')]))
  })

  test("a layer's ramp or threshold color reaches its bars, one scale across the lanes", async () => {
    const scores = [1, 2, 3].map(
      i =>
        new SimpleFeature({
          uniqueId: `s${i}`,
          refName: 'ctgA',
          start: 100 * i,
          end: 100 * i + 50,
          score: i,
        }),
    )
    const display = await templateDisplay(GC, {
      rpc: async (name, args) =>
        name === 'CoreGetEncodedLayers'
          ? {
              layers: (args.layers as LayerRequest[]).map(l =>
                encodeFeatures(scores, l.encoding, l.lanes),
              ),
            }
          : [],
    })
    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: {
        field: 'score',
        scale: { type: 'threshold', domain: ['2'], range: ['blue', 'red'] },
      },
    })
    await when(() => display.laneTrackCells.cells.size > 0, { timeout: 5000 })
    const scales = () => display.laneTracksState.colorScales
    const [blue, red] = ['blue', 'red'].map(c => cssColorToABGR(c))
    expect(scales().length).toBeGreaterThan(0)
    for (const scale of scales()) {
      expect(scale).toEqual({
        cuts: [2],
        colors: Uint32Array.from([blue, red]),
      })
    }
    const keys = display.laneTracksFetchSpecs.map(spec => spec.key)
    const cells = [...display.laneTrackCells.cells.values()]

    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: {
        field: 'score',
        scale: { type: 'threshold', domain: ['3'], range: ['blue', 'red'] },
      },
    })

    expect([...display.laneTrackCells.cells.values()]).toEqual(cells)
    for (const [i, cell] of [
      ...display.laneTrackCells.cells.values(),
    ].entries()) {
      expect(cell).toBe(cells[i])
    }
    for (const scale of scales()) {
      expect(scale).toMatchObject({ cuts: [3] })
    }

    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'score', scale: { type: 'linear', domainMin: 0 } },
    })

    expect(display.laneTracksFetchSpecs.map(spec => spec.key)).toEqual(keys)
    for (const scale of scales()) {
      expect(scale).toMatchObject({ domain: [0, 3], scale: 'linear' })
    }
    expect(
      display.laneTracksState.colorScales[0] &&
        'lut' in display.laneTracksState.colorScales[0],
    ).toBe(true)
  })

  // A color on a new field refetches every lane; until it lands, each lane
  // paints the values it holds through a ramp over them.
  test('a lane holding the numbers of an earlier color paints them while the refetch is on the way', async () => {
    const scores = [1, 2, 3].map(
      i =>
        new SimpleFeature({
          uniqueId: `s${i}`,
          refName: 'ctgA',
          start: 100 * i,
          end: 100 * i + 50,
          score: i,
          depth: 10 * i,
        }),
    )
    const display = await templateDisplay(GC, {
      rpc: async (name, args) =>
        name === 'CoreGetEncodedLayers'
          ? {
              layers: (args.layers as LayerRequest[]).map(l =>
                encodeFeatures(scores, l.encoding, l.lanes),
              ),
            }
          : [],
    })
    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'depth', scale: { type: 'linear' } },
    })
    await when(
      () =>
        display.laneTrackCells.layers.length > 0 &&
        display.laneTracksState.colorScales[0] !== undefined,
      { timeout: 5000 },
    )

    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'gc', scale: { type: 'linear' } },
    })

    const { cells } = display.laneTrackCells
    expect(cells.size).toBeGreaterThan(0)
    for (const cell of cells.values()) {
      const [layer] = cell.kind === 'laneTrack' ? cell.data.layers : []
      expect(layer?.heldColor).toBe(true)
      expect(layer && layerColorScale(layer, undefined)).toMatchObject({
        domain: [10, 30],
      })
    }
  })

  describe('a hover over a lane track', () => {
    // and one base at 600, which a large point draws far wider than itself
    const scores = [
      ...[1, 2, 3].map(
        i =>
          new SimpleFeature({
            uniqueId: `s${i}`,
            refName: 'ctgA',
            start: 100 * i,
            end: 100 * i + 50,
            score: i,
            kind: i === 2 ? 'b' : 'a',
          }),
      ),
      new SimpleFeature({
        uniqueId: 's4',
        refName: 'ctgA',
        start: 600,
        end: 601,
        score: 1,
        kind: 'a',
      }),
    ]

    async function hoverDisplay(
      calls: { name: string; args: Record<string, unknown> }[] = [],
    ) {
      const display = await templateDisplay(GC, {
        rpc: async (name, args) => {
          calls.push({ name, args })
          return name === 'CoreGetEncodedLayers'
            ? {
                layers: (args.layers as LayerRequest[]).map(l =>
                  encodeFeatures(scores, l.encoding, l.lanes),
                ),
              }
            : name === 'CoreGetEncodedFeature'
              ? scores[1]!.toJSON()
              : []
        },
      })
      setConf(display, 'laneTracks', [
        { name: 'cov', marks: [{ mark: 'line', encoding: { y: 'score' } }] },
        {
          name: 'GC',
          fromSequence: GC,
          marks: [{ mark: 'rect' }, { mark: 'bar', encoding: { y: 'score' } }],
        },
      ])
      await when(() => display.laneTrackCells.layers.some(l => l.entry === 1), {
        timeout: 5000,
      })
      return display
    }

    // where the anchor lane's strip for entry `entry` draws bp `bp`, mid-strip
    function pointAt(
      display: Awaited<ReturnType<typeof hoverDisplay>>,
      entry: number,
      bp: number,
    ) {
      const state = display.renderState
      const [key, layer] = [...state.layers].find(
        ([, l]) =>
          l.kind === 'laneTrack' &&
          l.entry === entry &&
          l.key.startsWith(`laneTrack:${display.anchorAssemblyName}\u0000`),
      )!
      const block = multiwayBlock(key, layer, state)
      const top = layer.kind === 'laneTrack' ? layer.top : 0
      return {
        x: makeBpMapper(block)(bp),
        y: top - display.scrollTop + 22,
        clientX: 0,
        clientY: 0,
      }
    }

    test('names the instance under the pointer through the mark display’s hit test', async () => {
      const display = await hoverDisplay()
      display.setPointer(pointAt(display, 1, 225))
      expect(display.hoverTarget).toBeUndefined()
      expect(display.laneTrackHover?.hit).toMatchObject({
        markIndex: 2,
        y: 2,
        start: 200,
        end: 250,
      })
      expect(display.laneTrackHover?.layer).toBe(1)
      display.setPointer(pointAt(display, 1, 175))
      expect(display.laneTrackHover).toBeUndefined()
    })

    test('reaches a large point’s ink beyond its bases, at the lane’s own zoom', async () => {
      const display = await hoverDisplay()
      setConf(display.configuration.laneTracks[1]!, 'marks', [
        { mark: 'point', encoding: { y: 'score', size: { value: 40 } } },
      ])
      await when(
        () =>
          [...display.laneTrackCells.cells.values()].some(
            cell => cell.kind === 'laneTrack' && cell.data.layers[1]?.glyph,
          ),
        { timeout: 5000 },
      )
      const { x, y } = pointAt(display, 1, 600.5)
      const hits = Array.from({ length: 60 }, (_, dy) => {
        display.setPointer({
          x: x + 15,
          y: y - 30 + dy,
          clientX: 0,
          clientY: 0,
        })
        return display.laneTrackHover?.hit.start
      })
      expect(hits).toContain(600)
    })

    test('a dragged lane’s values fold in where the drag lands, once it is let go', async () => {
      const display = await hoverDisplay()
      // a drag moves a lane only while the lanes are frozen
      display.setLanesFrozen(true)
      const mate = 'volvox_random'
      const mateSegments = () =>
        display.laneTrackPlacements
          .filter(p => p.held.assemblyName === mate)
          .map(p => p.segments.map(seg => seg.px))
      const before = mateSegments()
      expect(before.length).toBeGreaterThan(0)
      display.setLaneDragPx(mate, 240)
      expect(mateSegments()).toEqual(before)
      display.endLaneDrag(mate)
      await when(
        () =>
          mateSegments().length > 0 &&
          JSON.stringify(mateSegments()) !== JSON.stringify(before),
        { timeout: 5000 },
      )
      expect(display.laneMaps.size).toBe(0)
      const [first] = mateSegments()[0]!
      expect(first![0]).toBeCloseTo(before[0]![0]![0] + 240, 0)
    })

    test('opens the mark display’s hover box on the instance', async () => {
      const display = await hoverDisplay()
      const mouseState = pointAt(display, 1, 225)
      display.setPointer(mouseState)
      const { findByText } = render(
        createElement(LaneTrackTooltip, { model: display, mouseState }),
      )
      expect(await findByText(/volvox$/)).toBeTruthy()
      expect(await findByText('ctgA:201..250')).toBeTruthy()
      expect(await findByText('score: 2')).toBeTruthy()
    })

    test('a click opens the feature its request names, at the entry’s own mark index', async () => {
      const calls: { name: string; args: Record<string, unknown> }[] = []
      const display = await hoverDisplay(calls)
      display.setPointer(pointAt(display, 1, 225))
      display.selectHovered()
      await when(
        () => calls.some(call => call.name === 'CoreGetEncodedFeature'),
        { timeout: 5000 },
      )
      const { args } = calls.find(c => c.name === 'CoreGetEncodedFeature')!
      expect(args).toMatchObject({
        layer: 1,
        featureIndex: 1,
        adapterConfig: GC,
        region: { refName: 'ctgA' },
      })
    })

    test('a lane mark colored by a field keys its values in the legend', async () => {
      const display = await hoverDisplay()
      setConf(display.configuration.laneTracks[1]!.marks[0]!, 'encoding', {
        color: { field: 'kind' },
      })
      await when(
        () => display.colorScales.some(scale => scale.id === 'mark-1-color'),
        { timeout: 5000 },
      )
      const key = display.colorScales.find(scale => scale.id === 'mark-1-color')
      expect(
        key?.kind === 'categorical' && key.entries.map(e => e.value),
      ).toEqual(['a', 'b'])
    })
  })

  test('the key row names the strips in stacking order, and nothing is written over them', async () => {
    const display = await templateDisplay(GC)
    setConf(display, 'laneTracks', [
      { name: 'GC', fromSequence: GC },
      { name: 'Sites', fromSequence: GC, marks: [{ mark: 'rect' }] },
      { name: '', fromSequence: GC, marks: [{ mark: 'rect' }] },
    ])
    const key = display.keyRowScales.find(scale => scale.id === 'lane-tracks')
    expect(key).toMatchObject({
      title: 'Above the genes, top to bottom',
      entries: [{ label: 'GC' }, { label: 'Sites' }],
    })
    await when(() => display.laneTrackData.held.size > 0, { timeout: 5000 })
    const { queryAllByTestId } = render(
      createElement(LaneStripNotes, { model: display }),
    )
    expect(queryAllByTestId('multiway-strip-note')).toEqual([])
  })
})

// a layer's height is a band the lane gives up, so a write at or under 0 px,
// which would overlap the next layer's top, is refused
test('a lane track height must be positive', () => {
  const display = createDisplay()
  expect(() => {
    setConf(display, 'laneTracks', [{ height: 0 }])
  }).toThrow(/height/)
  setConf(display, 'laneTracks', [{ height: 12 }])
  expect(display.laneTrackHeights).toEqual([12])
})

test('a mark type edit rebuilds the mark list the backend factory is memoized on, and a color edit keeps it', () => {
  const display = createDisplay()
  setConf(display, 'laneTracks', [
    { marks: [{ mark: 'bar', encoding: { y: 'score' } }] },
  ])
  // observed, as the component observes it
  const stop = autorun(() => display.markList)
  const lanePasses = () =>
    display.markList.map(m => m.pass.id).filter(id => id.endsWith('#0'))
  const list = display.markList
  expect(lanePasses()).toEqual(['bar#0'])
  setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
    y: 'score',
    color: { value: 'red' },
  })
  expect(display.markList).toBe(list)
  setConf(display.configuration.laneTracks[0]!.marks[0]!, 'mark', {
    type: 'point',
  })
  expect(display.markList).not.toBe(list)
  expect(lanePasses()).toEqual(['point#0'])
  stop()
})

test("a lane mark's named constant color draws its key entry", () => {
  const display = createDisplay()
  setConf(display, 'laneTracks', [
    {
      marks: [
        {
          mark: 'bar',
          encoding: { y: 'score', color: { value: 'red', name: 'Far out' } },
          minBpPerPx: 1e6,
        },
        {
          mark: 'bar',
          encoding: { y: 'score', color: { value: 'teal', name: 'Coverage' } },
        },
      ],
    },
  ])
  expect(display.colorScales.at(-1)).toEqual({
    kind: 'categorical',
    id: 'mark-constants',
    entries: [{ value: 'Coverage', label: 'Coverage', color: 'teal' }],
  })
})
