import { createElement } from 'react'

import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { encodeFeatures } from '@jbrowse/core/util/markEncoding'
import { makeBpMapper } from '@jbrowse/render-core/canvas2dUtils'
import { bandInk } from '@jbrowse/synteny-core'
import { render } from '@testing-library/react'
import { when } from 'mobx'

import LaneLayerTitles from './components/LaneLayerTitles.tsx'
import {
  LANE_TEMPLATE_MAX_BP,
  barCellOf,
  barChannelsOf,
  laneLayerBlockSpan,
  laneLayerBpPerPx,
  laneLayerCellsOf,
  laneLayerDomains,
  laneLayerOrigin,
  laneLayerPlacementsOf,
  laneLayersPx,
  layerBandTops,
} from './laneLayers.ts'
import { rowFrameX } from './layoutMultiWay.ts'
import { drawnPx, screenMapOf } from './multiwayRenderTypes.ts'
import { createDisplay, createDisplayWithSession } from './testEnv.ts'

import type { HeldLaneLayer, LaneLayerFetchSpec } from './laneLayers.ts'
import type { Lane } from './laneStack.ts'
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

describe('a lane layer block', () => {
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
        const block = laneLayerBlockSpan(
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
    const block = laneLayerBlockSpan(
      [rowFrameX(frame, start, WIDTH), rowFrameX(frame, end, WIDTH)],
      { scale: 1, offset: 200 },
    )
    expect(block.screenStartPx).toBeLessThanOrEqual(0)
    expect(block.screenEndPx).toBeGreaterThanOrEqual(WIDTH)
  })
})

function held(layer: number, ...values: number[][]): HeldLaneLayer {
  return {
    key: '',
    assemblyName: 'a',
    layer,
    region: { assemblyName: 'a', refName: 'chr1', start: 0, end: 1 },
    channels: values.map(
      v =>
        ({
          count: v.length,
          x: new Uint32Array(v.length),
          x2: new Uint32Array(v.length),
          y: new Float32Array(v),
        }) as EncodedChannels,
    ),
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
    spansOf: () => [],
    bpPerPx: 1,
    canon: refName => refName,
    baseline: [],
    holes: [],
    glyphTop: 0,
    bandTop: 0,
    layerTop: 0,
    bandStart: 0,
    bandEnd: 0,
    ...overrides,
  }
}

describe('laneLayerPlacementsOf', () => {
  const onAxis: Span = [10, 20]
  const inputs = {
    lanes: [
      laneAt('a', { isAnchor: true, layerTop: 100 }),
      laneAt('b', { layerTop: 200 }),
    ],
    heights: [10, 6],
    held: new Map([
      ['s0', held(0, [1])],
      ['s1', held(1, [1])],
    ]),
    axisSpanOf: () => onAxis,
    canvasWidth: WIDTH,
  }

  test('an anchor payload takes the axis span, in its layer’s band', () => {
    const [first, second] = laneLayerPlacementsOf(inputs)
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
    expect(laneLayerPlacementsOf({ ...inputs, held: stray })).toEqual([])
  })

  test('an anchor payload off the axis is left out', () => {
    expect(
      laneLayerPlacementsOf({ ...inputs, axisSpanOf: () => undefined }),
    ).toEqual([])
  })

  test('a mate lane places a payload through its frame, and nothing without one', () => {
    const mate = { ...held(0, [1]), assemblyName: 'b' }
    const region = { ...mate.region, refName: 'chr11', start: 69_100_000 }
    const payload = new Map([
      ['m', { ...mate, region: { ...region, end: 69_200_000 } }],
    ])
    expect(laneLayerPlacementsOf({ ...inputs, held: payload })).toEqual([])
    const framed = {
      ...inputs,
      held: payload,
      lanes: [inputs.lanes[0]!, laneAt('b', { frame: frameOf(false) })],
    }
    const [placed] = laneLayerPlacementsOf(framed)
    expect(placed!.row).toBe(1)
    expect(placed!.segments[0]).toMatchObject({
      start: 69_100_000,
      end: 69_200_000,
    })
  })
})

describe('laneLayerCellsOf', () => {
  const placement = (pieces: number) => ({
    specLane: 's',
    held: held(0, [1, 2, 3]),
    row: 2,
    top: 5,
    height: 10,
    segments: Array.from({ length: pieces }, (_, i) => ({
      start: 10 * i,
      end: 10 * i + 5,
      px: [20 * i, 20 * i + 10] as Span,
    })),
  })
  const base = {
    domains: [[1, 3] as [number, number]],
    colorScales: [[undefined]],
    coloredLayersOf: (payload: HeldLaneLayer) => payload.channels,
  }

  test('each piece between a lane’s holes is its own layer, sharing one cell', () => {
    const { cells, layers } = laneLayerCellsOf({
      ...base,
      placements: [placement(2)],
    })
    expect(layers.map(l => l.key)).toEqual(['bars:s:0', 'bars:s:0:1'])
    expect([...cells.keys()]).toEqual(['bars:s:0', 'bars:s:0:1'])
    expect(cells.get('bars:s:0')).toBe(cells.get('bars:s:0:1'))
    expect(layers[1]).toMatchObject({
      row: 2,
      top: 5,
      height: 10,
      start: 10,
      end: 15,
      px: [20, 30],
    })
  })

  test('a layer with no shared domain draws nothing', () => {
    expect(
      laneLayerCellsOf({
        ...base,
        domains: [undefined],
        placements: [placement(1)],
      }).layers,
    ).toEqual([])
  })
})

describe('the shared domain', () => {
  test('is the union over every lane, per layer', () => {
    expect(
      laneLayerDomains(
        [held(0, [40, 45]), held(0, [35, 60]), held(1, [2, 3])],
        2,
      ),
    ).toEqual([
      [35, 60],
      [2, 3],
    ])
  })

  test("clips one lane's outliers rather than letting them set every lane's scale", () => {
    const typical = Array.from({ length: 400 }, (_, i) => 40 + (i % 21))
    expect(laneLayerDomains([held(0, typical), held(0, [7, 89])], 1)).toEqual([
      [40, 60],
    ])
  })

  test('is nothing for a layer nothing has loaded, and widens a single value', () => {
    expect(laneLayerDomains([held(0, [5, 5])], 2)).toEqual([[4, 6], undefined])
  })
})

describe('the bars a payload draws', () => {
  test('squish a value past the shared domain to its end, so no bar wears the clip strip', () => {
    const [channels] = held(0, [20, 45, 90]).channels
    expect([...barChannelsOf(channels!, [30, 60])!.y]).toEqual([30, 45, 60])
    expect(channels!.y).toEqual(new Float32Array([20, 45, 90]))
  })

  test('keep the payload own values where the domain holds them all', () => {
    const [channels] = held(0, [40, 45]).channels
    expect(barChannelsOf(channels!, [30, 60])!.y).toBe(channels!.y)
  })

  test('are one cell per payload and domain, so a settle uploads nothing', () => {
    const [channels] = held(0, [40, 45]).channels
    const cell = barCellOf(channels!, [30, 60])
    expect(barCellOf(channels!, [30, 60])).toBe(cell)
    expect(barCellOf(channels!, [30, 50])).not.toBe(cell)
  })

  test('are one cell per ramp table, whatever domain the ramp spans', () => {
    const [channels] = held(0, [40, 45]).channels
    const lut = new Uint8Array(1024)
    const cell = barCellOf(channels!, [30, 60], lut)
    expect(barCellOf(channels!, [30, 60], lut)).toBe(cell)
    expect(barCellOf(channels!, [30, 60], new Uint8Array(1024))).not.toBe(cell)
  })

  test('a bar grows from zero where the domain holds it, else from the nearer end', () => {
    expect(laneLayerOrigin([-2, 5])).toBe(0)
    expect(laneLayerOrigin([35, 60])).toBe(35)
    expect(laneLayerOrigin([-60, -35])).toBe(-35)
  })
})

test('a lane reads its layer at a power of two, so a resize inside one refetches nothing', () => {
  expect(laneLayerBpPerPx(190)).toBe(256)
  expect(laneLayerBpPerPx(200)).toBe(256)
  expect(laneLayerBpPerPx(170)).toBe(128)
  expect(laneLayerBpPerPx(0.3)).toBe(0.25)
})

test('bands stack from the lane layer top, a gap apart', () => {
  expect(layerBandTops(100, [24, 10])).toEqual([100, 126])
  expect(laneLayersPx([24, 10])).toBe(38)
})

test('a commit drops held payloads its specs no longer name, so a region the view left stops drawing', () => {
  const display = createDisplay()
  const kept = held(0, [40])
  const anchor = display.anchorAssemblyName
  const spec = (lane: string) => ({ lane, key: 'k', assemblyName: 'a' })
  display.setLaneLayerData(
    new Map([
      ['a\u00000\u00000', kept],
      ['a\u00000\u00001', held(0, [90])],
    ]),
    [spec('a\u00000\u00000'), spec('a\u00000\u00001')],
    anchor,
  )
  display.setLaneLayerData(new Map(), [spec('a\u00000\u00000')], anchor)
  expect([...display.laneLayerData.held.keys()]).toEqual(['a\u00000\u00000'])
  expect(display.laneLayerData.held.get('a\u00000\u00000')).toBe(kept)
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
    setConf(display, 'laneLayers', [
      {
        name: 'GC',
        adapter,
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

  const reads = (display: { laneLayersFetchSpecs: LaneLayerFetchSpec[] }) =>
    display.laneLayersFetchSpecs.map(spec => ({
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
      laneLayerSources: Map<string, { source: string }>[]
    }) =>
      Object.fromEntries(
        [...display.laneLayerSources[0]!].map(([lane, { source }]) => [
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

  test('an adapter that computes from no sequence is read by no lane, since each would read the one file at its own coordinates', async () => {
    const display = await templateDisplay({ type: 'Gff3TabixAdapter' })
    expect(reads(display)).toEqual([])
  })

  test('a lane whose genome the session lacks reads it once its temporary assembly is held', async () => {
    const display = await templateDisplay(GC, { mate: 'hg002' })
    expect(reads(display).map(read => read.lane)).toEqual(['volvox'])
    display.endDescribingLanes([], {
      hg002: { assembly: { name: 'hg002' } },
    })
    await when(() => display.holdsAssembly('hg002'), { timeout: 5000 })
    expect(reads(display).map(read => read.lane)).toEqual(['volvox', 'hg002'])
  })

  test('a lane wider than the cap is left out, and the title says to zoom in', async () => {
    const display = await templateDisplay(GC)
    expect(reads(display)).toHaveLength(2)
    expect(display.laneLayerTitles[0]!.text).not.toMatch(/zoom in/)
    display.lgv.setDisplayedRegions([
      {
        refName: 'ctgA',
        start: 0,
        end: 2 * LANE_TEMPLATE_MAX_BP,
        assemblyName: 'volvox',
      },
    ])
    display.lgv.showAllRegions()
    expect(reads(display)).toEqual([])
    expect(display.laneLayerTitles[0]!.text).toMatch(/ · zoom in$/)
  })

  test('a frozen lane zoomed in far from its fit is left out once its fetch region passes the cap', async () => {
    const display = await templateDisplay(GC)
    const view = display.lgv
    view.setDisplayedRegions([
      {
        refName: 'ctgA',
        start: 0,
        end: 2 * LANE_TEMPLATE_MAX_BP,
        assemblyName: 'volvox',
      },
    ])
    view.showAllRegions()
    display.setLanesFrozen(true)
    view.zoomTo(1)
    view.scrollTo(1.5 * LANE_TEMPLATE_MAX_BP)
    expect(display.lanesFrozen).toBe(true)
    expect(reads(display).map(read => read.lane)).toEqual(['volvox'])
  })

  // The worker reads no color a lane layer's mark declares, so the bars take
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
    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { value: 'red' },
    })
    await when(() => display.laneLayerCells.cells.size > 0, { timeout: 5000 })
    const barColors = () =>
      [...display.laneLayerCells.cells.values()].map(cell =>
        cell.kind === 'bars' ? cell.data.color : undefined,
      )
    expect(new Set(barColors())).toEqual(new Set([cssColorToABGR('red')]))
    const keys = display.laneLayersFetchSpecs.map(spec => spec.key)

    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { value: 'green' },
    })

    expect(display.laneLayersFetchSpecs.map(spec => spec.key)).toEqual(keys)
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
    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: {
        field: 'score',
        scale: { type: 'threshold', domain: ['2'], range: ['blue', 'red'] },
      },
    })
    await when(() => display.laneLayerCells.cells.size > 0, { timeout: 5000 })
    const scales = () =>
      display.laneLayerCells.layers.map(layer => layer.colorScale)
    const [blue, red] = ['blue', 'red'].map(c => cssColorToABGR(c))
    expect(scales().length).toBeGreaterThan(0)
    for (const scale of scales()) {
      expect(scale).toEqual({
        cuts: [2],
        colors: Uint32Array.from([blue, red]),
      })
    }
    const keys = display.laneLayersFetchSpecs.map(spec => spec.key)
    const cells = [...display.laneLayerCells.cells.values()]

    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: {
        field: 'score',
        scale: { type: 'threshold', domain: ['3'], range: ['blue', 'red'] },
      },
    })

    expect([...display.laneLayerCells.cells.values()]).toEqual(cells)
    for (const [i, cell] of [
      ...display.laneLayerCells.cells.values(),
    ].entries()) {
      expect(cell).toBe(cells[i])
    }
    for (const scale of scales()) {
      expect(scale).toMatchObject({ cuts: [3] })
    }

    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'score', scale: { type: 'linear', domainMin: 0 } },
    })

    expect(display.laneLayersFetchSpecs.map(spec => spec.key)).toEqual(keys)
    for (const scale of scales()) {
      expect(scale).toMatchObject({ domain: [0, 3], scale: 'linear' })
    }
    for (const cell of display.laneLayerCells.cells.values()) {
      expect(cell.kind === 'bars' && cell.lut).toBeInstanceOf(Uint8Array)
    }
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
    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'depth', scale: { type: 'linear' } },
    })
    await when(
      () =>
        display.laneLayerCells.layers.length > 0 &&
        display.laneLayerCells.layers.every(l => l.colorScale),
      { timeout: 5000 },
    )

    setConf(display.configuration.laneLayers[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { field: 'gc', scale: { type: 'linear' } },
    })

    const { layers, cells } = display.laneLayerCells
    expect(layers.length).toBeGreaterThan(0)
    for (const layer of layers) {
      expect(layer.colorScale).toMatchObject({ domain: [10, 30] })
    }
    for (const cell of cells.values()) {
      expect(cell.kind === 'bars' && cell.lut).toBeInstanceOf(Uint8Array)
    }
  })

  // The band is white in every theme, and a dark theme's palette text is white.
  test('the title is band ink, whatever the theme', async () => {
    const display = await templateDisplay(GC)
    const { getAllByTestId } = render(
      createElement(LaneLayerTitles, { model: display }),
    )
    const [title] = getAllByTestId('multiway-layer-title')
    expect(title!.style.color).toBe(bandInk().text)
  })
})

// a layer's height is a band the lane gives up, so a write at or under 0 px,
// which would overlap the next layer's top, is refused
test('a lane layer height must be positive', () => {
  const display = createDisplay()
  expect(() => {
    setConf(display, 'laneLayers', [{ height: 0 }])
  }).toThrow(/height/)
  setConf(display, 'laneLayers', [{ height: 12 }])
  expect(display.laneLayerHeights).toEqual([12])
})

test("a lane mark's named constant color draws its key entry", () => {
  const display = createDisplay()
  setConf(display, 'laneLayers', [
    {
      marks: [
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
