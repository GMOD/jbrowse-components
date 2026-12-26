import { NO_ROOT, hitIndexOf } from '@jbrowse/core/util/markEncoding'
import { SHAPE_CODES } from '@jbrowse/core/util/shapeNames'
import {
  HIDDEN_ROW,
  LINK_NO_REGION,
  RAMP_NO_VALUE_BITS,
  RowKeys,
  backToFront,
  buildRowTable,
  nearestMarkHit,
  pointInsetPx,
} from '@jbrowse/render-core/marks'

import { facetLayout } from './facet.ts'
import { findMarkHit, hitLocString, sameMarkHit } from './findMarkHit.ts'
import { withMateRegions } from './linkOwners.ts'
import { buildMarkList } from './markList.ts'
import { facetRowName, facetRowTable, keyRegion } from './rowTable.ts'

import type { MarkHitInfo } from './findMarkHit.ts'
import type {
  DisplayMark,
  MarkEntry,
  MarkRegionData,
  MarkRenderState,
  StoredLayer,
} from './markList.ts'
import type { CategoricalField } from '@jbrowse/core/util/categoricalField'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

Object.defineProperty(globalThis, 'devicePixelRatio', {
  value: 1,
  writable: true,
  configurable: true,
})

function lcg(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

function entries(...types: MarkEntry['type'][]): MarkEntry[] {
  return types.map(type => ({
    type,
    minBpPerPx: 0,
    maxBpPerPx: 0,
    placed: true,
    valued: true,
    linkShape: 'dome',
  }))
}

const STATE: MarkRenderState = {
  domainY: [0, 10],
  scaleTypeY: 'linear',
  symlogConstantY: 1,
  colorScales: [],
  colorsFromY: [],
  canvasWidth: 800,
  canvasHeight: 360,
  bpPerPx: 1.25,
  origin: 0,
  // a bar floored at a width past its bp puts ink neither lookup reaches
  minWidthPx: 0,
  markSizes: [3, 3, 3],
  sizeScales: [],
  linkRegions: [],
  valueInsetPx: pointInsetPx(3),
  rowHeight: 30,
  rowProportions: [1, 1, 1],
  scrollTop: 0,
}

const BLOCK: RenderBlock = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 0,
  screenEndPx: 800,
  reversed: false,
}

const REGIONS = [{ refName: 'ctgA', assemblyName: 'volvox' }]

const ASSEMBLY_ALIASES: Record<string, string | undefined> = { GRCh38: 'hg38' }
const sameAssembly = (a: string, b: string) =>
  (ASSEMBLY_ALIASES[a] ?? a) === (ASSEMBLY_ALIASES[b] ?? b)

// Bars dealt across `rows` in no order: most short, a few long, some written
// end first, some out of the domain either way, some at the origin.
function randomLayer(seed: number, n: number, rows: number): StoredLayer {
  const rand = lcg(seed)
  const x = new Uint32Array(n)
  const x2 = new Uint32Array(n)
  const y = new Float32Array(n)
  const row = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    const start = Math.floor(rand() * 1000)
    const length =
      rand() < 0.03 ? Math.floor(rand() * 300) : 1 + Math.floor(rand() * 20)
    const flip = rand() < 0.05
    x[i] = flip ? start + length : start
    x2[i] = flip ? start : start + length
    y[i] = rand() < 0.05 ? 0 : -3 + rand() * 16
    row[i] = Math.floor(rand() * rows)
  }
  return {
    count: n,
    skipped: 0,
    x,
    x2,
    y,
    row,
    color: new Uint32Array(n).fill(0xff0000ff),
    yMin: -3,
    yMax: 13,
  }
}

function withFlatbush(data: MarkRegionData): MarkRegionData {
  return {
    ...data,
    layers: data.layers.map(l => ({
      ...l,
      flatbush: l.count > 0 ? hitIndexOf(l.x, l.x2, l.y, l.count) : undefined,
    })),
  }
}

function byIndex(marks: DisplayMark[]): DisplayMark[] {
  return marks.map(m => ({ ...m, hitBy: 'index' }))
}

// Every instance asked, back to front, with no window to prune any: where the
// ink says the nearest is.
function nearestInkOf(
  marks: DisplayMark[],
  data: MarkRegionData,
  state: MarkRenderState,
  block: RenderBlock,
  x: number,
  y: number,
) {
  const hit = nearestMarkHit(marks, [block], () => data, state, x, y, {
    radiusPx: 8,
    candidates: (d, m) => backToFront(0, d.layers[marks[m]!.markIndex]!.count),
  })
  return hit && { markIndex: marks[hit.mark]!.markIndex, instance: hit.index }
}

// The hit each way at random hovers — by rows, through the Flatbush over the
// same lanes, and, where `truth`, over every instance — the same.
function parity(
  types: MarkEntry['type'][],
  data: MarkRegionData,
  state: MarkRenderState,
  { block = BLOCK, probes = 600, truth = true } = {},
) {
  expect(data.layers.every(l => l.flatbush === undefined)).toBe(true)
  const marks = buildMarkList(entries(...types))
  const byRows = new Map([[0, data]])
  const indexed = new Map([[0, withFlatbush(data)]])
  const rand = lcg(11)
  const differ: [number, number, MarkHitInfo?, MarkHitInfo?][] = []
  let hits = 0
  for (let k = 0; k < probes; k++) {
    const x = rand() * state.canvasWidth
    const y = rand() * state.canvasHeight
    const got = findMarkHit(
      x,
      y,
      [block],
      byRows,
      marks,
      state,
      REGIONS,
      sameAssembly,
    )
    const want = findMarkHit(
      x,
      y,
      [block],
      indexed,
      byIndex(marks),
      state,
      REGIONS,
      sameAssembly,
    )
    const ink = truth ? nearestInkOf(marks, data, state, block, x, y) : got
    if (
      JSON.stringify(got) !== JSON.stringify(want) ||
      got?.instance !== ink?.instance ||
      got?.markIndex !== ink?.markIndex
    ) {
      differ.push([x, y, got, want])
    }
    hits += got ? 1 : 0
  }
  expect(differ.slice(0, 3)).toEqual([])
  return { hits, probes }
}

test('a bar by its row answers what the Flatbush answers', () => {
  const layer = randomLayer(1, 1500, 12)
  const { hits, probes } = parity(['bar'], { layers: [layer] }, STATE)
  expect(hits).toBeGreaterThan(probes / 4)
})

test('of two bars under the cursor, the one drawn over the other answers', () => {
  const layer: StoredLayer = {
    count: 3,
    skipped: 0,
    x: Uint32Array.from([100, 90, 95]),
    x2: Uint32Array.from([140, 150, 145]),
    y: Float32Array.from([5, 6, 7]),
    color: new Uint32Array(3).fill(0xff0000ff),
    yMin: 5,
    yMax: 7,
  }
  const state = { ...STATE, rowHeight: STATE.canvasHeight }
  const marks = buildMarkList(entries('bar'))
  const data = new Map([[0, { layers: [layer] }]])
  const hit = findMarkHit(
    96,
    300,
    [BLOCK],
    data,
    marks,
    state,
    REGIONS,
    sameAssembly,
  )
  expect(hit?.instance).toBe(2)
})

test('a constant color answers a hover as the one number the layer holds', () => {
  const layer: StoredLayer = {
    count: 2,
    skipped: 0,
    x: Uint32Array.from([100, 200]),
    x2: Uint32Array.from([140, 240]),
    y: Float32Array.from([5, 6]),
    color: 0xff0000ff,
    yMin: 5,
    yMax: 6,
  }
  const state = { ...STATE, rowHeight: STATE.canvasHeight }
  const marks = buildMarkList(entries('bar'))
  const data = new Map([[0, { layers: [layer] }]])
  const hit = findMarkHit(
    176,
    300,
    [BLOCK],
    data,
    marks,
    state,
    REGIONS,
    sameAssembly,
  )
  expect(hit?.instance).toBe(1)
  expect(hit?.color).toBe(0xff0000ff)
})

test('a hover carries the line naming its feature, and none where the lane holds nothing', () => {
  const layer: StoredLayer = {
    count: 2,
    skipped: 0,
    x: Uint32Array.from([100, 200]),
    x2: Uint32Array.from([140, 240]),
    y: Float32Array.from([5, 6]),
    color: 0xff0000ff,
    tooltip: ['NM_007294.4(BRCA1):c.5266dup', ''],
    yMin: 5,
    yMax: 6,
  }
  const state = { ...STATE, rowHeight: STATE.canvasHeight }
  const marks = buildMarkList(entries('bar'))
  const data = new Map([[0, { layers: [layer] }]])
  const at = (x: number) =>
    findMarkHit(x, 300, [BLOCK], data, marks, state, REGIONS, sameAssembly)
  expect(at(96)?.tooltip).toBe('NM_007294.4(BRCA1):c.5266dup')
  expect(at(176)?.instance).toBe(1)
  expect(at(176)).not.toHaveProperty('tooltip')
})

test('a ramp value hovered tells no value apart from text that is no number', () => {
  const bits = Uint32Array.from([RAMP_NO_VALUE_BITS, 0x7fc00000])
  const layer: StoredLayer = {
    count: 2,
    skipped: 0,
    x: Uint32Array.from([100, 200]),
    x2: Uint32Array.from([140, 240]),
    y: Float32Array.from([5, 6]),
    color: undefined,
    colorValue: new Float32Array(bits.buffer, bits.byteOffset, bits.length),
    yMin: 5,
    yMax: 6,
  }
  const state = { ...STATE, rowHeight: STATE.canvasHeight }
  const marks = buildMarkList(entries('bar'))
  const data = new Map([[0, { layers: [layer] }]])
  const at = (x: number) =>
    findMarkHit(x, 300, [BLOCK], data, marks, state, REGIONS, sameAssembly)
      ?.colorMissing
  expect(at(96)).toBe(true)
  expect(at(176)).toBe(false)
})

test('a bar with no row lane, the whole canvas its band, answers the same', () => {
  const { row: _row, ...layer } = randomLayer(2, 800, 1)
  const state = { ...STATE, rowHeight: STATE.canvasHeight }
  const { hits, probes } = parity(['bar'], { layers: [layer] }, state)
  expect(hits).toBeGreaterThan(probes / 4)
})

test('a bar hanging from a baseline mid-band answers the same from either side of it', () => {
  const { row: _row, ...layer } = randomLayer(9, 800, 1)
  const state: MarkRenderState = {
    ...STATE,
    domainY: [-8, 8],
    rowHeight: STATE.canvasHeight,
  }
  const { hits, probes } = parity(['bar'], { layers: [layer] }, state)
  expect(hits).toBeGreaterThan(probes / 4)
})

test('a thick rule answers the same from past its value', () => {
  const { row: _row, ...layer } = randomLayer(10, 800, 1)
  const state = { ...STATE, rowHeight: STATE.canvasHeight, markSizes: [12] }
  const { hits, probes } = parity(['rule'], { layers: [layer] }, state)
  expect(hits).toBeGreaterThan(probes / 10)
})

test('a reversed block and a scrolled plot answer the same', () => {
  const layer = randomLayer(3, 1500, 20)
  const { hits, probes } = parity(
    ['bar'],
    { layers: [layer] },
    { ...STATE, scrollTop: 95 },
    { block: { ...BLOCK, reversed: true } },
  )
  expect(hits).toBeGreaterThan(probes / 4)
})

const SQUASHED = {
  ...STATE,
  rowHeight: STATE.canvasHeight / 400,
  markSizes: [6, 6],
}

test('rules over squashed rows answer the same, their strokes reaching past the band', () => {
  const layers = [randomLayer(4, 1200, 400)]
  const { hits, probes } = parity(['rule'], { layers }, SQUASHED)
  expect(hits).toBeGreaterThan(probes / 4)
})

// A line's square caps stand half its width past its bp, which the window
// reaches by half the mark's size.
test('lines over squashed rows answer what the Flatbush answers', () => {
  const layers = [randomLayer(5, 1200, 400), randomLayer(4, 1200, 400)]
  const { hits, probes } = parity(['line', 'rule'], { layers }, SQUASHED)
  expect(hits).toBeGreaterThan(probes / 4)
})

// 1 bp a px, so a 10 bp feature every 300 bp leaves a linear segment of
// nearly 300 px between two midpoints, its middle meeting no instance's span.
const SPARSE_BLOCK: RenderBlock = { ...BLOCK, end: 800 }
const SPARSE: MarkRenderState = {
  ...STATE,
  bpPerPx: 1,
  rowHeight: STATE.canvasHeight,
}

function linearLine() {
  return buildMarkList([{ ...entries('line')[0]!, interpolate: 'linear' }])
}

test('a linear segment across a gap between sparse instances answers the instance at its nearer end', () => {
  const layer: StoredLayer = {
    count: 3,
    skipped: 0,
    x: Uint32Array.from([0, 300, 600]),
    x2: Uint32Array.from([10, 310, 610]),
    y: Float32Array.from([2, 8, 4]),
    color: 0xff0000ff,
    yMin: 2,
    yMax: 8,
  }
  const data = new Map([[0, { layers: [layer] }]])
  for (const reversed of [false, true]) {
    const block = { ...SPARSE_BLOCK, reversed }
    const column = (bp: number) =>
      Array.from({ length: SPARSE.canvasHeight }, (_, y) =>
        findMarkHit(
          reversed ? SPARSE.canvasWidth - bp : bp,
          y,
          [block],
          data,
          linearLine(),
          SPARSE,
          REGIONS,
          sameAssembly,
        ),
      ).filter(h => h !== undefined)
    const answered = (bp: number) => new Set(column(bp).map(h => h.instance))
    expect(answered(100)).toEqual(new Set([0]))
    expect(answered(200)).toEqual(new Set([1]))
    expect(answered(400)).toEqual(new Set([1]))
    expect(answered(500)).toEqual(new Set([2]))
  }
})

test('a point wider than the grab radius answers from anywhere on it and past its rim', () => {
  const layer: StoredLayer = {
    count: 1,
    skipped: 0,
    x: Uint32Array.of(400),
    x2: Uint32Array.of(401),
    y: Float32Array.of(5),
    glyph: Uint8Array.of(SHAPE_CODES.circle),
    color: 0xff0000ff,
    yMin: 5,
    yMax: 5,
  }
  const region = withFlatbush({ layers: [layer] })
  const data = new Map([[0, region]])
  const marks = buildMarkList(entries('point'))
  const state = { ...SPARSE, markSizes: [24] }
  for (const reversed of [false, true]) {
    const block = { ...SPARSE_BLOCK, reversed }
    const box = marks[0]!.ink!(region, block, state, 0)!
    const at = (dx: number, dy: number) =>
      findMarkHit(
        box.left + 12 + dx,
        box.top + 12 + dy,
        [block],
        data,
        marks,
        state,
        REGIONS,
        sameAssembly,
      )?.instance
    expect([at(11, 0), at(-11, 0), at(0, 11), at(0, -11)]).toEqual([0, 0, 0, 0])
    expect([at(15, 0), at(0, -15)]).toEqual([0, 0])
    expect(at(21, 0)).toBeUndefined()
  }
})

// Rows of two series each, sparse, written series by series in start order:
// the lookup by rows answers what the ink over every instance answers.
function sparseSeriesLayer(seed: number, rows: number): StoredLayer {
  const rand = lcg(seed)
  const x: number[] = []
  const x2: number[] = []
  const y: number[] = []
  const row: number[] = []
  const series: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < 2; s++) {
      let at = Math.floor(rand() * 100)
      while (at < 800) {
        const length = 5 + Math.floor(rand() * 10)
        x.push(at)
        x2.push(at + length)
        y.push(rand() * 10)
        row.push(r)
        series.push(r * 2 + s)
        at += length + 20 + Math.floor(rand() * 250)
      }
    }
  }
  const count = x.length
  return {
    count,
    skipped: 0,
    x: Uint32Array.from(x),
    x2: Uint32Array.from(x2),
    y: Float32Array.from(y),
    row: Uint32Array.from(row),
    series: Uint32Array.from(series),
    color: 0xff0000ff,
    yMin: 0,
    yMax: 10,
  }
}

test('sparse linear series answer what the ink over every instance answers', () => {
  const layer = sparseSeriesLayer(12, 4)
  const state = { ...SPARSE, rowHeight: SPARSE.canvasHeight / 4 }
  const marks = linearLine()
  const data: MarkRegionData = { layers: [layer] }
  const regions = new Map([[0, data]])
  for (const reversed of [false, true]) {
    const block = { ...SPARSE_BLOCK, reversed }
    const rand = lcg(5)
    const differ: [number, number, number?, number?][] = []
    let hits = 0
    for (let k = 0; k < 1500; k++) {
      const x = rand() * state.canvasWidth
      const y = rand() * state.canvasHeight
      const got = findMarkHit(
        x,
        y,
        [block],
        regions,
        marks,
        state,
        REGIONS,
        sameAssembly,
      )
      const ink = nearestInkOf(marks, data, state, block, x, y)
      if (got?.instance !== ink?.instance) {
        differ.push([x, y, got?.instance, ink?.instance])
      }
      hits += got ? 1 : 0
    }
    expect(differ.slice(0, 3)).toEqual([])
    expect(hits).toBeGreaterThan(50)
  }
})

test('keys the row table places, hides and reorders answer the same', () => {
  const keys = 16
  const slot = new Uint32Array(keys)
  for (let k = 0; k < keys; k++) {
    slot[k] = k % 5 === 0 ? HIDDEN_ROW : (k * 7) % keys
  }
  const layer = randomLayer(6, 1500, keys + 2)
  const state = {
    ...STATE,
    rowHeight: STATE.canvasHeight / keys,
    rowTable: buildRowTable(slot),
  }
  const { hits, probes } = parity(['bar'], { layers: [layer] }, state)
  expect(hits).toBeGreaterThan(probes / 5)
})

test('a facet with a hidden section answers from the rows it shows', () => {
  const layer = randomLayer(7, 1500, 12)
  const region: MarkRegionData = {
    layers: [layer],
    facet: [
      { key: 'a', firstRow: 0, rowCount: 4 },
      { key: 'b', firstRow: 4, rowCount: 4 },
      { key: 'c', firstRow: 8, rowCount: 4 },
    ],
  }
  const field = {
    field: 'group',
    compare: (p: string, q: string) => p.localeCompare(q),
    sectionLabel: (key: string) => key,
  } as unknown as CategoricalField
  const rowKeys = new RowKeys()
  const keyed = keyRegion(region, rowKeys, 'group', facetRowName)
  const rowTable = facetRowTable(
    rowKeys.names.slice(),
    facetLayout([region], field, new Set(['b']), [true]),
  )
  const state = { ...STATE, rowTable }
  const { hits, probes } = parity(['bar'], keyed, state)
  expect(hits).toBeGreaterThan(probes / 5)
  const marks = buildMarkList(entries('bar'))
  const regions = new Map([[0, keyed]])
  const rand = lcg(3)
  for (let k = 0; k < 300; k++) {
    const hit = findMarkHit(
      rand() * state.canvasWidth,
      rand() * state.canvasHeight,
      [BLOCK],
      regions,
      marks,
      state,
      REGIONS,
      sameAssembly,
    )
    expect(rowKeys.names[hit?.row ?? 0]!.startsWith('b')).toBe(false)
  }
})

const LINK_BLOCKS: RenderBlock[] = [
  { ...BLOCK, screenEndPx: 400 },
  { ...BLOCK, displayedRegionIndex: 1, screenStartPx: 400 },
]

function linkLayer(x2RefNames: string[], extra?: Partial<StoredLayer>) {
  const layer: StoredLayer = {
    count: 1,
    skipped: 0,
    x: Uint32Array.of(100),
    x2: Uint32Array.of(50),
    y: Float32Array.of(5),
    x2Ref: Uint32Array.of(0),
    x2RefNames,
    color: 0xff0000ff,
    yMin: 5,
    yMax: 5,
    ...extra,
  }
  return layer
}

// The first instance a sweep down the column at bp 100 answers.
function linkHit(
  data: MarkRegionData,
  blocks: RenderBlock[],
  regions: readonly { refName: string; assemblyName: string }[],
) {
  const [mark] = buildMarkList([{ ...entries('link')[0]!, linkShape: 'line' }])
  const state: MarkRenderState = {
    ...STATE,
    bpPerPx: 2.5,
    linkRegions: blocks.map(b => ({
      anchorPx: b.screenStartPx,
      anchorBp: 0,
      signedPxPerBp: 0.4,
      leftPx: b.screenStartPx,
      rightPx: b.screenEndPx,
    })),
  }
  const map = new Map([[0, data]])
  return Array.from({ length: 360 }, (_, y) =>
    findMarkHit(40, y, blocks, map, [mark!], state, regions, sameAssembly),
  ).find(h => h !== undefined)
}

test('a link answers a hover off its instances alone, the nearest of them, the later of two at one place', () => {
  const rand = lcg(5)
  const count = 400
  const at = () => Math.floor(rand() * 1000)
  const x = Uint32Array.from({ length: count }, at)
  const x2 = Uint32Array.from({ length: count }, at)
  x[count - 1] = x[0]!
  x2[count - 1] = x2[0]!
  const layer = linkLayer(['ctgA'], {
    count,
    x,
    x2,
    y: undefined,
    row: Uint32Array.from({ length: count }, (_, i) =>
      i === count - 1 ? 0 : i % 12,
    ),
    x2Ref: new Uint32Array(count),
    x2Region: new Uint32Array(count),
  })
  const marks = buildMarkList([{ ...entries('link')[0]!, valued: false }])
  const data = { layers: [layer] }
  const state: MarkRenderState = {
    ...STATE,
    linkRegions: [{ anchorPx: 0, anchorBp: 0, signedPxPerBp: 0.8 }],
  }
  let hits = 0
  for (let k = 0; k < 300; k++) {
    const px = rand() * state.canvasWidth
    const py = rand() * state.canvasHeight
    const got = findMarkHit(
      px,
      py,
      [BLOCK],
      new Map([[0, data]]),
      marks,
      state,
      REGIONS,
      sameAssembly,
    )
    expect(got?.instance).toBe(
      nearestInkOf(marks, data, state, BLOCK, px, py)?.instance,
    )
    expect(got?.instance).not.toBe(0)
    hits += got ? 1 : 0
  }
  expect(hits).toBeGreaterThan(100)
})

const ALIASES: Record<string, Record<string, string> | undefined> = {
  volvox: { chrB: 'ctgB' },
  other: { s1: 'scaffold1' },
}
const canonical = (assemblyName: string, name: string) =>
  ALIASES[assemblyName]?.[name] ?? name

const mateRegion = (index: number, refName: string, assemblyName: string) => ({
  index,
  refName,
  start: 0,
  end: 1000,
  assemblyName,
})

test('a link to another sequence names both feet, each on its own sequence', () => {
  const layer = linkLayer(['ctgB'], { x2Region: Uint32Array.of(1) })
  const hit = linkHit({ layers: [layer] }, LINK_BLOCKS, [
    { refName: 'ctgA', assemblyName: 'volvox' },
    { refName: 'ctgB', assemblyName: 'volvox' },
  ])
  expect(hit).toMatchObject({ refName: 'ctgA', x2RefName: 'ctgB', bp: 100 })
  expect(hitLocString(hit!)).toBe('ctgA:101 → ctgB:51')
})

test('a link to another sequence keeps its two feet under a flatten root', () => {
  const layer = linkLayer(['ctgB'], {
    x2Region: Uint32Array.of(1),
    root: Uint32Array.of(0),
  })
  const hit = linkHit({ layers: [layer] }, LINK_BLOCKS, [
    { refName: 'ctgA', assemblyName: 'volvox' },
    { refName: 'ctgB', assemblyName: 'volvox' },
  ])
  expect(hit).toMatchObject({ root: 0, start: 100, end: 50 })
  expect(hitLocString(hit!)).toBe('ctgA:101 → ctgB:51')
})

test("a rect sharing a flatten root with a link to another sequence spans its own sequence's feet alone", () => {
  const rect: StoredLayer = {
    count: 1,
    skipped: 0,
    x: Uint32Array.of(600),
    x2: Uint32Array.of(700),
    row: new Uint32Array(1),
    root: Uint32Array.of(0),
    color: 0xff0000ff,
    yMin: Infinity,
    yMax: -Infinity,
  }
  const link = (x2Region: number) =>
    linkLayer(['ctgB'], {
      x2: Uint32Array.of(900),
      x2Region: Uint32Array.of(x2Region),
      root: Uint32Array.of(0),
    })
  const hover = (x2Region: number) =>
    findMarkHit(
      650 / STATE.bpPerPx,
      15,
      [BLOCK],
      new Map([[0, { layers: [rect, link(x2Region)] }]]),
      buildMarkList(entries('rect')),
      STATE,
      [
        { refName: 'ctgA', assemblyName: 'volvox' },
        { refName: 'ctgB', assemblyName: 'volvox' },
      ],
      sameAssembly,
    )
  expect(hover(1)).toMatchObject({ root: 0, start: 100, end: 700 })
  expect(hover(0)).toMatchObject({ root: 0, start: 100, end: 900 })
})

test("a link between two assemblies' same-named contigs names both feet, the far one with its assembly", () => {
  const hover = (far: string) =>
    linkHit(
      { layers: [linkLayer(['chr1'], { x2Region: Uint32Array.of(1) })] },
      LINK_BLOCKS,
      [
        { refName: 'chr1', assemblyName: 'hg38' },
        { refName: 'chr1', assemblyName: far },
      ],
    )!
  const across = hover('hs1')
  expect(across).toMatchObject({
    refName: 'chr1',
    x2RefName: 'chr1',
    x2AssemblyName: 'hs1',
    start: 100,
    end: 50,
  })
  expect(hitLocString(across)).toBe('chr1:101 → {hs1}chr1:51')
  const aliased = hover('GRCh38')
  expect(aliased.x2RefName).toBeUndefined()
  expect(hitLocString(aliased)).toBe('chr1:51..100')
})

test("a link's hit carries the raw value its strokeWidth reads", () => {
  const layer = linkLayer(['ctgA'], {
    x2Region: Uint32Array.of(0),
    size: Float32Array.of(3.5),
  })
  const hit = linkHit(
    { layers: [layer] },
    [{ ...BLOCK, screenEndPx: 400 }],
    [{ refName: 'ctgA', assemblyName: 'volvox' }],
  )
  expect(hit?.size).toBe(3.5)
})

test("a far foot on no displayed region prints the assembly's refName, not the file's", () => {
  const data = withMateRegions(
    { layers: [linkLayer(['chrB'])] },
    [mateRegion(0, 'ctgA', 'volvox')],
    canonical,
    0,
  )
  const hit = linkHit(
    data,
    [{ ...BLOCK, screenEndPx: 400 }],
    [{ refName: 'ctgA', assemblyName: 'volvox' }],
  )
  expect(data.layers[0]!.x2Region).toEqual(Uint32Array.of(LINK_NO_REGION))
  expect(hit).toMatchObject({ refName: 'ctgA', x2RefName: 'ctgB' })
})

test("a far foot on another assembly's displayed region places there", () => {
  const data = withMateRegions(
    { layers: [linkLayer(['s1'])] },
    [mateRegion(0, 'ctgA', 'volvox'), mateRegion(1, 'scaffold1', 'other')],
    canonical,
    0,
  )
  const hit = linkHit(data, LINK_BLOCKS, [
    { refName: 'ctgA', assemblyName: 'volvox' },
    { refName: 'scaffold1', assemblyName: 'other' },
  ])
  expect(data.layers[0]!.x2Region).toEqual(Uint32Array.of(1))
  expect(hit).toMatchObject({ refName: 'ctgA', x2RefName: 'scaffold1' })
})

test("a far foot off screen on another assembly's displayed contig prints that assembly's refName", () => {
  const data = withMateRegions(
    { layers: [linkLayer(['s1'])] },
    [
      mateRegion(0, 'ctgA', 'volvox'),
      { ...mateRegion(1, 'scaffold1', 'other'), start: 500 },
    ],
    canonical,
    0,
  )
  const hit = linkHit(
    data,
    [{ ...BLOCK, screenEndPx: 400 }],
    [
      { refName: 'ctgA', assemblyName: 'volvox' },
      { refName: 'scaffold1', assemblyName: 'other' },
    ],
  )
  expect(data.layers[0]!.x2Region).toEqual(Uint32Array.of(LINK_NO_REGION))
  expect(hit).toMatchObject({ refName: 'ctgA', x2RefName: 'scaffold1' })
})

test('a block of a spliced feature answers as the feature, a hit of its own on each block', () => {
  const span = (x: number[], x2: number[], root: number[]): StoredLayer => ({
    count: x.length,
    skipped: 0,
    x: Uint32Array.from(x),
    x2: Uint32Array.from(x2),
    row: new Uint32Array(x.length),
    root: Uint32Array.from(root),
    color: 0xff0000ff,
    yMin: Infinity,
    yMax: -Infinity,
  })
  const data = new Map([
    [
      0,
      {
        layers: [
          span([0, 500], [400, 600], [5, 6]),
          span([0, 300, 500, 700], [100, 400, 600, 800], [5, 5, 6, NO_ROOT]),
        ],
      },
    ],
  ])
  const marks = buildMarkList(entries('rect', 'rect'))
  const at = (bp: number) =>
    findMarkHit(
      bp / STATE.bpPerPx,
      15,
      [BLOCK],
      data,
      marks,
      STATE,
      REGIONS,
      sameAssembly,
    )!
  const first = at(50)
  expect(first).toMatchObject({ markIndex: 1, root: 5, start: 0, end: 400 })
  // the box reads its color and value rows off the block, so a stored hover
  // moves with the pointer
  expect(at(350)).toMatchObject({ root: 5, start: 0, end: 400 })
  expect(sameMarkHit(first, at(350))).toBe(false)
  expect(sameMarkHit(first, at(60))).toBe(true)
  expect(at(750)).toMatchObject({ start: 700, end: 800 })
  expect(at(750).root).toBeUndefined()
})

test('a span written end first reads as the range it covers', () => {
  const hit = { refName: 'ctgA', start: 500, end: 100 } as MarkHitInfo
  expect(hitLocString(hit)).toBe('ctgA:101..500')
  expect(hitLocString({ ...hit, x2RefName: 'ctgA' })).toBe('ctgA:101..500')
})

// a diamond reaches past half its size, so it answers from further off than a
// disc does
test('a large diamond answers wherever its ink is in reach', () => {
  const n = 12
  const data = withFlatbush({
    layers: [
      {
        ...randomLayer(5, n, 3),
        glyph: new Uint8Array(n).fill(SHAPE_CODES.diamond),
      },
    ],
  })
  const state = {
    ...STATE,
    rowHeight: 120,
    markSizes: [24],
    valueInsetPx: pointInsetPx(24),
  }
  const marks = buildMarkList(entries('point'))
  const rand = lcg(11)
  const hits = { found: 0, missed: 0 }
  for (let k = 0; k < 3000; k++) {
    const x = rand() * state.canvasWidth
    const y = rand() * state.canvasHeight
    const want = nearestInkOf(marks, data, state, BLOCK, x, y)
    const got = findMarkHit(
      x,
      y,
      [BLOCK],
      new Map([[0, data]]),
      marks,
      state,
      REGIONS,
      sameAssembly,
    )
    if (want) {
      hits[got?.instance === want.instance ? 'found' : 'missed']++
    }
  }
  expect(hits.found).toBeGreaterThan(100)
  expect(hits.missed).toBe(0)
})
