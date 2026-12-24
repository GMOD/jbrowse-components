import { NO_VALUE_ABGR } from '@jbrowse/core/util/markEncoding'
import { SHAPE_CODES } from '@jbrowse/core/util/shapeNames'
import { keyWindowsOf } from '@jbrowse/display-kit/keyWindows'
import { RAMP_NO_VALUE_BITS, rampValueBits } from '@jbrowse/render-core/marks'

import { regionsKeyOnScreen } from './keyOnScreen.ts'

import type { LinksOnScreen } from './keyOnScreen.ts'
import type { MarkRegionData, StoredLayer } from './markList.ts'

const RED = 0xff0000ff
const GREEN = 0xff00ff00
const BLUE = 0xffff0000

// region 0 shows chr1:1000-2000, region 1 chr2:0-500
const windows = keyWindowsOf([
  { displayedRegionIndex: 0, refName: 'chr1', start: 1000, end: 2000 },
  { displayedRegionIndex: 1, refName: 'chr2', start: 0, end: 500 },
])

function layer(
  spans: [number, number][],
  colors: number[],
  extra: Partial<StoredLayer> = {},
): StoredLayer {
  return {
    count: spans.length,
    skipped: 0,
    yMin: 0,
    yMax: 0,
    x: Uint32Array.from(spans, s => s[0]),
    x2: Uint32Array.from(spans, s => s[1]),
    color: Uint32Array.from(colors),
    scale: {
      kind: 'categorical',
      field: 'type',
      domain: [],
      entries: [
        { value: 'gene', color: RED },
        { value: 'exon', color: GREEN },
        { value: 'CDS', color: BLUE },
      ],
    },
    ...extra,
  }
}

const noLinks: LinksOnScreen = () => () => false

function keyed(regions: Map<number, MarkRegionData>, links = noLinks) {
  return regionsKeyOnScreen(regions, windows, links).flatMap(r =>
    r.layers.flatMap(l =>
      l.scale?.kind === 'categorical' ? l.scale.entries.map(e => e.value) : [],
    ),
  )
}

test('a category painted only in the fetch buffer keys nothing', () => {
  const data = layer(
    [
      [1500, 1600],
      [200, 300],
      [900, 1100],
    ],
    [RED, GREEN, BLUE],
  )
  expect(keyed(new Map([[0, { layers: [data] }]]))).toEqual(['gene', 'CDS'])
})

test('a region with no window keys nothing', () => {
  const data = layer([[1500, 1600]], [RED])
  expect(keyed(new Map([[2, { layers: [data] }]]))).toEqual([])
})

test('a hidden entry stays, the key being its way back', () => {
  const data = layer([[1500, 1600]], [RED])
  const scale = data.scale!
  const hidden = {
    ...data,
    scale:
      scale.kind === 'categorical'
        ? {
            ...scale,
            entries: [
              ...scale.entries,
              { value: 'UTR', color: 0, hidden: true },
            ],
          }
        : scale,
  }
  expect(keyed(new Map([[0, { layers: [hidden] }]]))).toEqual(['gene', 'UTR'])
})

test('a link keys where its curve is on screen, whatever its span touches', () => {
  const data = layer(
    [
      [1500, 1600],
      [100, 300],
      [1200, 9000],
    ],
    [RED, GREEN, BLUE],
    { x2Region: new Uint32Array(3) },
  )
  const asked: [number, number][] = []
  const links: LinksOnScreen = (_region, regionIndex, markIndex) => {
    asked.push([regionIndex, markIndex])
    return i => i === 1
  }
  const beside = layer([[1500, 1600]], [RED])
  expect(keyed(new Map([[0, { layers: [beside, data] }]]), links)).toEqual([
    'gene',
    'exon',
  ])
  expect(asked).toEqual([[0, 1]])
})

test("a shape's entries key by the glyph drawn on screen", () => {
  const data = layer(
    [
      [1500, 1600],
      [100, 200],
    ],
    [RED, RED],
    {
      glyph: Uint8Array.from([SHAPE_CODES.diamond, SHAPE_CODES.square]),
      shapeScale: {
        kind: 'shape',
        field: 'strand',
        domain: [],
        entries: [
          { value: '1', shape: 'diamond' },
          { value: '-1', shape: 'square' },
        ],
      },
    },
  )
  const [region] = regionsKeyOnScreen(
    new Map([[0, { layers: [data] }]]),
    windows,
    noLinks,
  )
  expect(region!.layers[0]!.shapeScale!.entries.map(e => e.value)).toEqual([
    '1',
  ])
})

test('a number lane keys its no-value and not-a-number rows only where they show', () => {
  // MISSING stands for the no-value bits, which no number spells
  const MISSING = -1
  const lane = (values: number[]) => {
    const out = Float32Array.from(values)
    const bits = rampValueBits(out)
    values.forEach((v, i) => {
      if (v === MISSING) {
        bits[i] = RAMP_NO_VALUE_BITS
      }
    })
    return out
  }
  const data = (values: number[]) =>
    layer(
      [
        [1500, 1600],
        [100, 200],
      ],
      [],
      {
        color: undefined,
        colorValue: lane(values),
        scale: {
          kind: 'threshold',
          field: 'score',
          domain: [5],
          missing: true,
          notNumber: true,
        },
      },
    )
  const keyOf = (values: number[]) =>
    regionsKeyOnScreen(
      new Map([[0, { layers: [data(values)] }]]),
      windows,
      noLinks,
    )[0]!.layers[0]!.scale
  expect(keyOf([3, MISSING])).toMatchObject({
    missing: false,
    notNumber: false,
  })
  expect(keyOf([MISSING, 3])).toMatchObject({ missing: true, notNumber: false })
  expect(keyOf([Number.NaN, MISSING])).toMatchObject({
    missing: false,
    notNumber: true,
  })
})

test('a ramp keeps its extent, and its no-value row only where it shows', () => {
  const ramp = {
    kind: 'ramp' as const,
    field: 'score',
    scale: 'linear' as const,
    domain: [0, 10] as [number, number],
    pinned: [false, false] as [boolean, boolean],
    extent: [0, 10] as [number, number],
    lut: new Uint8Array(0),
    missing: true,
  }
  const data = layer(
    [
      [1500, 1600],
      [100, 200],
    ],
    [RED, NO_VALUE_ABGR],
    {
      scale: ramp,
    },
  )
  const [region] = regionsKeyOnScreen(
    new Map([[0, { layers: [data] }]]),
    windows,
    noLinks,
  )
  expect(region!.layers[0]!.scale).toEqual({ ...ramp, missing: false })
})
