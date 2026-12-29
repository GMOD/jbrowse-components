import { createElement } from 'react'

import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'
import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature, getBpDisplayStr } from '@jbrowse/core/util'
import { testAssembly } from '@jbrowse/display-test-utils'
import { when } from 'mobx'
import { renderToString } from 'react-dom/server'

import { NO_OPS } from './alignmentOps.ts'
import { SvgLaneHeaders } from './components/SvgLaneHeaders.tsx'
import { lanePanelsForRegion } from './lanePanels.ts'
import { laneTrackSpecLane } from './laneTracks.ts'
import { laneHeaderMenuItems } from './menus.ts'
import { ANCHOR_RULE_KEY, buildAnchorRule } from './multiwayGeometry.ts'
import { PX_ORIGIN } from './multiwayRenderTypes.ts'
import { parseRowSpan, rowSpanPivot } from './rowSpans.ts'
import { createDisplayWithSession, heldSpecs } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { MultiWayCell } from './multiwayRenderTypes.ts'

const A = 'volvox'
const B = 'volvox_random'
const C = 'volvox_ins'

// 0-based half-open, as the locstrings in SPANS read
const ANCHOR = { refName: 'ctgA', start: 1000, end: 3000 }
const B_SPAN = { refName: 'ctgB', start: 5000, end: 9000 }
const C_SPAN = { refName: 'ctgC', start: 100, end: 1100 }
const SPANS = {
  [A]: 'ctgA:1,001-3,000',
  [B]: 'ctgB:5,001-9,000',
  [C]: 'ctgC:101-1,100',
}

/** an anchor record placing `lane`, or a pair link when `anchorRef` is a lane's */
function record(
  id: string,
  [refName, start, end]: [string, number, number],
  [assemblyName, mateRef, mateStart, mateEnd]: [string, string, number, number],
  strand = 1,
) {
  return new SimpleFeature({
    uniqueId: id,
    refName,
    start,
    end,
    strand,
    mate: { assemblyName, refName: mateRef, start: mateStart, end: mateEnd },
  })
}

// every assembly holds each contig these tests draw, `contigb` an alias
const contig = (refName: string, end: number) => ({
  assemblyName: 'volvox',
  refName,
  start: 0,
  end,
})
const assemblyOf = () =>
  testAssembly({
    regions: [
      contig('ctgA', 50_000),
      contig('ctgB', 50_000),
      contig('ctgC', 50_000),
      contig('CM090045.1', 110_000_000),
    ],
    aliases: { chra: 'ctgA', contigb: 'ctgB' },
  })

async function spannedDisplay({
  spans = SPANS,
  features = [
    record('a1', ['ctgA', 1200, 1800], [B, 'ctgB', 5200, 5800]),
    record('a2', ['ctgA', 2000, 2600], [B, 'ctgB', 7000, 7600]),
  ],
  region = { start: 0, end: 50_000 },
  bpPerPx = 10,
  offsetPx = 0,
  trackAssemblyNames = [A, B, C],
  sort = [B, C],
  ...sessionOpts
}: {
  spans?: Record<string, string>
  features?: SimpleFeature[]
  region?: { start: number; end: number }
  bpPerPx?: number
  offsetPx?: number
  trackAssemblyNames?: string[]
  sort?: string[]
} & Pick<
  NonNullable<Parameters<typeof createDisplayWithSession>[0]>,
  'syntenyAdapter' | 'assemblyAliases' | 'laneField'
> = {}) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames,
    geneTracks: [],
    rpc: () => new Promise(() => {}),
    assemblyOf,
    ...sessionOpts,
  })
  const view = display.lgv
  view.setDisplayedRegions([{ refName: 'ctgA', ...region, assemblyName: A }])
  view.zoomTo(bpPerPx)
  view.scrollTo(offsetPx)
  setConf(display, ['rows', 'spans'], spans)
  setConf(display, ['rows', 'sort'], sort)
  display.setFeatures(features)
  // every record here is in view once the view's settled blocks catch up
  await when(() => display.visibleGroups.length === features.length, {
    timeout: 5000,
  })
  await settled(display)
  return display
}

/** the lane frames hold the span decisions, which the autorun installs */
async function settled(display: MultiWaySyntenyDisplayModel) {
  await when(
    () =>
      display.rowAssemblies.every(lane =>
        display.isSpannedLane(lane)
          ? display.laneDecisions.get(lane) ===
            display.rowSpanDecisions.get(display.laneKey(lane))
          : true,
      ) && display.laneDecisions.size > 0,
    { timeout: 5000 },
  )
}

function laneOf(display: MultiWaySyntenyDisplayModel, name: string) {
  return display.laneStack.lanes.find(lane => lane.assemblyName === name)!
}

/** a stack px span on screen, as `viewMap` draws it */
function onScreen(
  display: MultiWaySyntenyDisplayModel,
  [a, b]: readonly number[],
) {
  const { scale, offset } = display.viewMap
  return [scale * a! + offset, scale * b! + offset] as const
}

/** where a lane draws `[start, end)` of its contig on screen */
function screenSpan(
  display: MultiWaySyntenyDisplayModel,
  name: string,
  { refName, start, end }: { refName: string; start: number; end: number },
) {
  const span = laneOf(display, name).spanOf(refName, start, end)
  expect(span).toBeDefined()
  return onScreen(display, span!)
}

function expectOneSheet(display: MultiWaySyntenyDisplayModel) {
  const anchor = screenSpan(display, A, ANCHOR)
  const b = screenSpan(display, B, B_SPAN)
  const c = screenSpan(display, C, C_SPAN)
  const bpPerPx = display.lgv.bpPerPx
  // each row's drawn length over its bp is the anchor's
  expect((anchor[1] - anchor[0]) * bpPerPx).toBeCloseTo(2000, 6)
  expect((b[1] - b[0]) * bpPerPx).toBeCloseTo(4000, 6)
  expect((c[1] - c[0]) * bpPerPx).toBeCloseTo(1000, 6)
  // and every left edge is the anchor span's
  expect(b[0]).toBeCloseTo(anchor[0], 6)
  expect(c[0]).toBeCloseTo(anchor[0], 6)
  return anchor[0]
}

test('two rows of different length draw at the anchor bp per px, left edges together, at two zooms and after a pan', async () => {
  const display = await spannedDisplay()
  const view = display.lgv
  expect(expectOneSheet(display)).toBeCloseTo(1000 / 10 - view.offsetPx, 6)

  view.zoomTo(4)
  expectOneSheet(display)

  view.horizontalScroll(150)
  const left = expectOneSheet(display)
  expect(left).toBeCloseTo(1000 / view.bpPerPx - view.offsetPx, 6)
})

test('a row longer than the anchor span draws past it, and its fetch window covers it there', async () => {
  const display = await spannedDisplay({
    features: [
      record('a1', ['ctgA', 1200, 1800], [B, 'ctgB', 5200, 5800]),
      // B's last kilobase, past the anchor span's end on screen
      record('a2', ['ctgA', 2400, 2900], [B, 'ctgB', 8200, 8900]),
    ],
  })
  const anchorEnd = screenSpan(display, A, ANCHOR)[1]
  const tail = screenSpan(display, B, {
    refName: 'ctgB',
    start: 8000,
    end: 9000,
  })
  expect(tail[0]).toBeGreaterThan(anchorEnd - 1e-6)
  expect(tail[1] - tail[0]).toBeCloseTo(1000 / display.lgv.bpPerPx, 6)
  // the record placed there draws, its lane end past the anchor span too
  const placed = laneOf(display, B).placements.get(
    display.groups.find(g => g.feature.id() === 'a2')!.key,
  )
  expect(onScreen(display, placed!.spans[0]!)[1]).toBeGreaterThan(anchorEnd)

  const [region] = display.laneWindows.get(B)!.regions
  expect(region!.refName).toBe('ctgB')
  expect(region!.start).toBeLessThanOrEqual(B_SPAN.start)
  expect(region!.end).toBeGreaterThanOrEqual(B_SPAN.end)
})

// HG00133#1's PIF rows at the amylase locus (amylaseLanes.test.ts), on the
// test session's names: a 94 kb deletion and a reversed copy against the anchor
const AMY = [
  [103_500_000, 103_620_893, 103_648_773, 103_769_666, 1],
  [103_715_097, 103_732_624, 103_769_666, 103_787_184, 1],
  [103_715_097, 103_732_624, 103_862_188, 103_879_705, -1],
  [103_619_297, 103_620_893, 103_879_705, 103_881_330, -1],
  [103_732_641, 103_800_000, 103_881_330, 103_948_689, 1],
] as const

async function amylaseDisplay(spans: Record<string, string>) {
  const display = await spannedDisplay({
    spans,
    features: AMY.map(([s, e, ms, me, strand], i) =>
      record(`amy${i}`, ['ctgA', s, e], [B, 'CM090045.1', ms, me], strand),
    ),
    region: { start: 103_000_000, end: 104_500_000 },
    bpPerPx: 400,
    offsetPx: 500_000 / 400,
  })
  await when(() => display.laneDecisions.get(B) !== undefined, {
    timeout: 5000,
  })
  return display
}

test('a spanned row opens no hole and states no change where its records would give both', async () => {
  const unspanned = await amylaseDisplay({})
  expect(unspanned.laneOpenings(B, 'CM090045.1').length).toBeGreaterThan(0)
  const changesOf = ({ laneHeaderRows }: typeof unspanned) =>
    laneHeaderRows.find(r => r.assemblyName === B)!.changes
  // unstated ones, which its header leaves out
  expect(unspanned.laneChanges(B, 'CM090045.1')).not.toEqual([])
  expect(changesOf(unspanned)).toBeUndefined()

  const display = await amylaseDisplay({
    [A]: 'ctgA:103,500,001-103,800,000',
    [B]: 'CM090045.1:103,648,774-103,948,689',
  })
  expect(display.laneOpenings(B, 'CM090045.1')).toEqual([])
  expect(display.laneChanges(B, 'CM090045.1')).toEqual([])
  const row = display.laneHeaderRows.find(r => r.assemblyName === B)!
  expect(row.changes).toBeUndefined()
  expect(row.repeats).toBeUndefined()
  expect(row.alsoOn).toBeUndefined()
  expect(display.repeatNotice).toBeUndefined()
})

test('nothing draws outside a span, the anchor row included', async () => {
  const display = await spannedDisplay({
    features: [
      // reaches past both ends of the anchor's span and of B's
      record('wide', ['ctgA', 500, 3500], [B, 'ctgB', 4500, 9500]),
      // on screen, but wholly past B's span
      record('past', ['ctgA', 2800, 2900], [B, 'ctgB', 9500, 9800]),
    ],
  })
  const anchor = screenSpan(display, A, ANCHOR)
  const b = screenSpan(display, B, B_SPAN)
  const within = (span: readonly number[], [lo, hi]: readonly number[]) => {
    const [x0, x1] = onScreen(display, span)
    expect(Math.min(x0, x1)).toBeGreaterThanOrEqual(lo! - 1e-6)
    expect(Math.max(x0, x1)).toBeLessThanOrEqual(hi! + 1e-6)
  }
  const key = display.groups[0]!.key
  for (const [name, edges] of [
    [A, anchor],
    [B, b],
  ] as const) {
    const lane = laneOf(display, name)
    expect(lane.baseline.length).toBeGreaterThan(0)
    for (const span of lane.baseline) {
      within(span, edges)
    }
    for (const span of lane.placements.get(key)!.spans) {
      within(span, edges)
    }
  }
  const past = display.groups.find(g => g.feature.id() === 'past')!.key
  expect(laneOf(display, B).placements.has(past)).toBe(false)
  // a gene reaching past B's span is cut to it, and one wholly outside is not placed
  within(laneOf(display, B).spanOf('ctgB', 0, 20_000)!, b)
  expect(laneOf(display, B).spanOf('ctgB', 9500, 9900)).toBeUndefined()
  expect(laneOf(display, A).spanOf('ctgA', 3500, 3900)).toBeUndefined()
})

test("the anchor's lane track strip stops at its span", async () => {
  const display = await spannedDisplay({ region: { start: 0, end: 10_000 } })
  setConf(display, 'laneTracks', [
    { name: 'gc', marks: [{ mark: 'bar', encoding: { y: 'score' } }] },
  ])
  const lane = laneTrackSpecLane(A, 0, 0)
  const spec = { lane, key: 'k', assemblyName: A }
  display.setLaneTrackData(
    new Map([
      [
        lane,
        {
          ...spec,
          layer: 0,
          region: {
            assemblyName: A,
            refName: 'ctgA',
            start: 0,
            end: 10_000,
          },
          channels: [],
        },
      ],
    ]),
    [spec],
    A,
  )
  expect(display.laneTrackPlacements.map(p => p.segments)).toEqual([
    [{ start: 1000, end: 3000, px: [100, 300] }],
  ])
})

test("the anchor's rule ticks its span alone", async () => {
  const display = await spannedDisplay({ region: { start: 0, end: 10_000 } })
  const rule = buildAnchorRule({
    stack: display.laneStack,
    ticks: display.anchorTickXs,
    stroke: 'black',
  }).cells.get(ANCHOR_RULE_KEY)
  const { rectPositions } = (rule as Extract<MultiWayCell, { kind: 'glyphs' }>)
    .data
  expect(
    [...rectPositions].filter((_, i) => i % 2 === 0).map(x => x - PX_ORIGIN),
  ).toEqual([200])
})

test('a row no anchor record places still draws, and its neighbour ribbons do', async () => {
  const display = await spannedDisplay()
  // C is placed by no anchor record
  expect(display.groups.every(g => !g.mates.has(C))).toBe(true)
  expect(display.rowAssemblies).toEqual([B, C])
  const c = laneOf(display, C)
  expect(c.frame?.refName).toBe('ctgC')
  expect(c.baseline.length).toBeGreaterThan(0)
  expect(display.laneWindows.get(C)).toBeDefined()

  const specs = display.laneLinksFetchSpecs
  expect(specs.map(s => [s.assemblyName, s.lowerAssembly])).toEqual([[B, C]])
  const forward = record('L1', ['ctgB', 5500, 6000], [C, 'ctgC', 200, 700])
  const reversed = record(
    'L2',
    ['ctgB', 7000, 7300],
    [C, 'ctgC', 800, 1100],
    -1,
  )
  const held = new Map([
    [
      specs[0]!.lane,
      { key: specs[0]!.key, ops: NO_OPS, links: [forward, reversed] },
    ],
  ])
  display.setLaneLinks(held, heldSpecs(held), display.anchorAssemblyName)
  expect(
    display.ribbonGeometry.targets.flatMap(t =>
      'linkId' in t ? [t.linkId] : [],
    ),
  ).toEqual(['L1', 'L2'])
})

test('a reversed row draws its span right to left from the anchor span left edge', async () => {
  const display = await spannedDisplay({
    spans: { ...SPANS, [C]: 'ctgC:101-1,100[rev]' },
  })
  const anchor = screenSpan(display, A, ANCHOR)
  const c = laneOf(display, C)
  expect(c.frame!.flipped).toBe(true)
  const bpPerPx = display.lgv.bpPerPx
  // in the interval's own order: its first base 1 kb right of its last,
  // which sits at the anchor span's left edge
  const [firstX, lastX] = onScreen(display, c.spanOf('ctgC', 100, 1100)!)
  expect(lastX).toBeCloseTo(anchor[0], 6)
  expect(firstX).toBeCloseTo(anchor[0] + 1000 / bpPerPx, 6)
})

test('votes, pins, freeze and flip leave a spanned row where its span puts it, and its menu offers none of them', async () => {
  const display = await spannedDisplay()
  const decided = display.laneDecisions.get(B)
  display.setLanesFrozen(true)
  display.flipLane(B)
  display.pinLane(B, { refName: 'ctgB', at: 7000 })
  display.setLaneDragPx(B, 40)
  display.nudgeLane(B, 40)
  display.setFeatures([
    record('moved', ['ctgA', 1200, 1800], [B, 'ctgB', 8200, 8800]),
  ])
  await settled(display)
  expect(display.laneDecisions.get(B)).toBe(decided)
  expect(display.laneDragPx.size).toBe(0)
  const lane = laneOf(display, B)
  expect(display.slidableLaneAt(lane.glyphTop + 1 - display.scrollTop)).toBe(
    undefined,
  )
  const labels = laneHeaderMenuItems(display, lane).map(item =>
    'label' in item && typeof item.label === 'string' ? item.label : '',
  )
  expect(labels).not.toContain('Horizontally flip lane')
  expect(labels).not.toContain('Re-align lane')
  expect(labels.filter(label => /^(Show|Unpin) /.test(label))).toEqual([])
})

test.each([false, true])(
  'taking a span away draws the lane as if it never had one (frozen: %s)',
  async frozen => {
    const never = await spannedDisplay({ spans: {} })
    const display = await spannedDisplay({
      spans: { [B]: 'ctgB:5,001-5,400' },
    })
    expect(laneOf(display, B).frame?.span).toBeDefined()
    if (frozen) {
      display.setLanesFrozen(true)
    }
    setConf(display, ['rows', 'spans'], {})
    await settled(display)
    const drawn = laneOf(display, B)
    expect(drawn.frame?.span).toBeUndefined()
    expect(drawn.baseline).toEqual(laneOf(never, B).baseline)
  },
)

test('a malformed span is reported in the notices, and draws as no span', async () => {
  const display = await spannedDisplay({
    spans: { [B]: 'ctgB:9,000-1', [C]: 'nonsense' },
  })
  expect(display.notices).toEqual([
    expect.stringMatching(/^rows\.spans\.volvox_random: /),
    expect.stringMatching(/^rows\.spans\.volvox_ins: /),
  ])
  expect(display.isSpannedLane(B)).toBe(false)
  expect(() => display.laneStack).not.toThrow()
})

test('with no spans nothing reads one', async () => {
  const { display } = createDisplayWithSession()
  expect(display.rowSpans.size).toBe(0)
  expect(display.spannedLanes).toEqual([])
  expect(display.notices).toEqual([])
})

test("a spanned row's header states its span's locstring and length, the anchor's included, on screen and in the SVG export", async () => {
  const display = await spannedDisplay()
  const rows = display.laneHeaderRows
  const anchor = rows.find(r => r.assemblyName === A)!
  expect(anchor.label).toContain('ctgA:1,001..3,000')
  expect(anchor.label).not.toContain(display.anchorLocString)
  expect(anchor.scale).toBe(getBpDisplayStr(2000))
  expect(anchor.scaleTitle).toMatch(/span of this row/)
  const b = rows.find(r => r.assemblyName === B)!
  expect(b.label).toContain('ctgB:5,001..9,000')
  expect(b.scale).toBe(getBpDisplayStr(4000))
  const c = rows.find(r => r.assemblyName === C)!
  expect(c.label).toContain('ctgC:101..1,100')
  expect(c.scale).toBe(getBpDisplayStr(1000))

  // the export's header layer, which renderSvg draws from laneHeaderRows
  const svg = renderToString(
    createElement(
      'svg',
      null,
      createElement(SvgLaneHeaders, {
        rows: display.laneHeaderRows,
        width: display.canvasWidthPx,
        fontFamily: 'sans-serif',
      }),
    ),
  )
  for (const text of [
    'ctgA:1,001..3,000',
    'ctgB:5,001..9,000',
    'ctgC:101..1,100',
  ]) {
    expect(svg).toContain(text)
  }
  for (const bp of [2000, 4000, 1000]) {
    expect(svg).toContain(`>${getBpDisplayStr(bp)}<`)
  }
  expect(svg).not.toContain(display.anchorLocString)
  expect(svg).not.toContain(`>${getBpDisplayStr(display.stackBpSpan)}<`)
})

test('the lane picker lists a spanned lane no record places', async () => {
  // a track not naming C, so only its span puts it in the picker
  const display = await spannedDisplay({ trackAssemblyNames: [A, B] })
  expect(display.groups.every(g => !g.mates.has(C))).toBe(true)
  expect(display.laneUniverse.map(lane => lane.name)).toContain(C)
})

/** a packed CIGAR, `[length, op]` pairs */
const cigar = (...ops: [number, number][]) =>
  Uint32Array.from(ops.map(([length, op]) => (length << 4) | op))
// 200 matched, 100 the record's own side has and its mate lacks, 700 matched
const WITH_DELETION = cigar([200, CIGAR_M], [100, CIGAR_D], [700, CIGAR_M])
// 300 matched, 100 the mate has and the record's own side lacks, 600 matched
const WITH_INSERTION = cigar([300, CIGAR_M], [100, CIGAR_I], [600, CIGAR_M])

/** the px a target's ribbons reach on their upper and lower rows */
function ribbonReach(display: MultiWaySyntenyDisplayModel, target: number) {
  const upper = [Infinity, -Infinity]
  const lower = [Infinity, -Infinity]
  for (const cell of display.ribbonGeometry.cells.values()) {
    if (cell.kind === 'ribbons') {
      const d = cell.data
      for (let i = 0; i < d.instanceCount; i++) {
        if (d.instanceFeatureIdx[i] === target) {
          for (const x of [d.bp1[i]!, d.bp2[i]!]) {
            upper[0] = Math.min(upper[0]!, x)
            upper[1] = Math.max(upper[1]!, x)
          }
          for (const x of [d.bp3[i]!, d.bp4[i]!]) {
            lower[0] = Math.min(lower[0]!, x)
            lower[1] = Math.max(lower[1]!, x)
          }
        }
      }
    }
  }
  return { upper, lower }
}

/** the px a lane draws `[start, end)` over, ascending */
function pxOf(
  display: MultiWaySyntenyDisplayModel,
  name: string,
  refName: string,
  start: number,
  end: number,
) {
  const [a, b] = laneOf(display, name).spanOf(refName, start, end)!
  return [Math.min(a, b), Math.max(a, b)]
}

function expectReach(
  reach: { upper: number[]; lower: number[] },
  upper: number[],
  lower: number[],
) {
  // Float32 buffers, so within a hundredth of a px
  expect(reach.upper[0]).toBeCloseTo(upper[0]!, 2)
  expect(reach.upper[1]).toBeCloseTo(upper[1]!, 2)
  expect(reach.lower[0]).toBeCloseTo(lower[0]!, 2)
  expect(reach.lower[1]).toBeCloseTo(lower[1]!, 2)
}

test('a record crossing a span edge is cut on both rows together, through its CIGAR, strand honoured', async () => {
  const anchorRecords = [
    // crosses the anchor span's end at 3,000, a deletion before it: the
    // anchor's 500 bp to the edge are the mate's first 400
    record('fwd', ['ctgA', 2500, 3500], [B, 'ctgB', 7000, 7900]),
    // reversed, crosses B's span start at 5,000, an insertion before it:
    // the mate's last 600 bp from its end are the anchor's first 500
    record('rev', ['ctgA', 1100, 2000], [B, 'ctgB', 4600, 5600], -1),
    // no CIGAR, reversed across the anchor's end: cut in proportion, the
    // anchor's last 200 bp in the span joining the mate's last 200
    record('plain', ['ctgA', 2800, 3200], [B, 'ctgB', 8000, 8400], -1),
  ]
  const display = await spannedDisplay({ features: anchorRecords })
  display.setFeatures(
    anchorRecords,
    A,
    undefined,
    new Map([
      ['fwd', WITH_DELETION],
      ['rev', WITH_INSERTION],
    ]),
  )
  const { groupTarget } = display.ribbonGeometry
  const keyOf = (id: string) =>
    display.groups.find(g => g.feature.id() === id)!.key
  expectReach(
    ribbonReach(display, groupTarget.get(keyOf('fwd'))!),
    pxOf(display, A, 'ctgA', 2500, 3000),
    pxOf(display, B, 'ctgB', 7000, 7400),
  )
  expectReach(
    ribbonReach(display, groupTarget.get(keyOf('rev'))!),
    pxOf(display, A, 'ctgA', 1100, 1600),
    pxOf(display, B, 'ctgB', 5000, 5600),
  )

  expectReach(
    ribbonReach(display, groupTarget.get(keyOf('plain'))!),
    pxOf(display, A, 'ctgA', 2800, 3000),
    pxOf(display, B, 'ctgB', 8200, 8400),
  )

  const specs = display.laneLinksFetchSpecs
  const links = [
    // forward, crosses B's span end at 9,000 after a deletion
    record('L-fwd', ['ctgB', 8500, 9500], [C, 'ctgC', 150, 1050]),
    // reversed, crosses C's span start at 100 after an insertion
    record('L-rev', ['ctgB', 6000, 6900], [C, 'ctgC', 0, 1000], -1),
    // no CIGAR, forward across B's end: cut in proportion
    record('P-fwd', ['ctgB', 8800, 9200], [C, 'ctgC', 300, 700]),
    // no CIGAR, reversed across B's start
    record('P-rev', ['ctgB', 4800, 5200], [C, 'ctgC', 600, 1000], -1),
  ]
  const held = new Map([
    [
      specs[0]!.lane,
      {
        key: specs[0]!.key,
        ops: new Map([
          ['L-fwd', WITH_DELETION],
          ['L-rev', WITH_INSERTION],
        ]),
        links,
      },
    ],
  ])
  display.setLaneLinks(held, heldSpecs(held), display.anchorAssemblyName)
  const { linkTarget } = display.ribbonGeometry
  const linkReach = (id: string) => ribbonReach(display, linkTarget.get(id)!)
  expectReach(
    linkReach('L-fwd'),
    pxOf(display, B, 'ctgB', 8500, 9000),
    pxOf(display, C, 'ctgC', 150, 550),
  )
  expectReach(
    linkReach('L-rev'),
    pxOf(display, B, 'ctgB', 6000, 6800),
    pxOf(display, C, 'ctgC', 100, 1000),
  )
  expectReach(
    linkReach('P-fwd'),
    pxOf(display, B, 'ctgB', 8800, 9000),
    pxOf(display, C, 'ctgC', 300, 500),
  )
  expectReach(
    linkReach('P-rev'),
    pxOf(display, B, 'ctgB', 5000, 5200),
    pxOf(display, C, 'ctgC', 600, 800),
  )
})

test('a mate span written under a contig alias draws its records and ribbons, and fetches under the canonical name', async () => {
  const display = await spannedDisplay({
    spans: { ...SPANS, [B]: 'contigB:5,001-9,000' },
  })
  const lane = laneOf(display, B)
  expect(lane.frame?.refName).toBe('ctgB')
  expect(lane.placements.size).toBe(2)
  expect(display.ribbonGeometry.groupTarget.size).toBe(2)
  expect(display.laneWindows.get(B)!.regions[0]!.refName).toBe('ctgB')
})

test("a mate span draws records whose file spells its contig by an alias, and prints and fetches the contig's own name", async () => {
  const placing = (id: string, start: number, mateStart: number) =>
    record(
      id,
      ['ctgA', start, start + 600],
      [B, 'contigB', mateStart, mateStart + 600],
    )
  const display = await spannedDisplay({
    features: [placing('a1', 1200, 5200), placing('a2', 2000, 7000)],
  })
  expect(laneOf(display, B).placements.size).toBe(2)
  expect(display.ribbonGeometry.groupTarget.size).toBe(2)
  expect(display.laneWindows.get(B)!.regions[0]!.refName).toBe('ctgB')
  expect(
    display.laneHeaderRows.find(row => row.assemblyName === B)!.label,
  ).toContain('ctgB:5,001..9,000')
  const { mates } = lanePanelsForRegion({
    groups: display.groups,
    ops: display.featureOps,
    rowAssemblies: display.rowAssemblies,
    laneDecisions: display.laneDecisions,
    region: ANCHOR,
    anchorCanon: display.anchorCanon,
    trackAssemblyNames: [A, B],
    laneKey: display.laneKey,
  })
  expect(mates.map(m => m.assemblyName)).toEqual([B])

  // a refetch spelling it the same leaves every lane's decision as it is
  const held = display.laneDecisions.get(B)
  display.setFeatures([placing('a3', 1200, 5200), placing('a4', 2000, 7000)])
  expect(display.rowSpanDecisions.get(display.laneKey(B))).toBe(held)
})

test("a span naming its genome by an alias makes a lane under the adapter's name for it, which its pair fetches ask for", async () => {
  const display = await spannedDisplay({
    // the track spells it as the span does, and only the adapter otherwise
    trackAssemblyNames: [A, B, 'insAlias'],
    syntenyAdapter: { type: 'PAFAdapter', assemblyNames: [A, B, C] },
    assemblyAliases: { insAlias: C },
    spans: { [A]: SPANS[A], [B]: SPANS[B], insAlias: SPANS[C] },
    sort: [B, 'insAlias'],
  })
  expect(display.rowAssemblies).toEqual([B, C])
  expect(
    display.laneLinksFetchSpecs.map(s => [
      s.lane,
      s.assemblyName,
      s.lowerAssembly,
    ]),
  ).toEqual([[`${B}|${C}`, B, C]])
  setConf(display, ['rows', 'spans'], { '{insAlias}ctgC': SPANS[C] })
  expect(display.spannedLanes).toEqual([`{${C}}ctgC`])
})

test("a spanned lane's fetch windows hold to its span and what the screen can show of it", async () => {
  const near = await spannedDisplay({
    region: { start: 0, end: 5_000_000 },
    bpPerPx: 1,
    features: [],
  })
  for (const [name, { refName, start, end }] of [
    [B, B_SPAN],
    [C, C_SPAN],
  ] as const) {
    const [region] = near.laneWindows.get(name)!.regions
    expect(region!.refName).toBe(refName)
    expect(region!.start).toBeGreaterThanOrEqual(start)
    expect(region!.end).toBeLessThanOrEqual(end)
    expect(region!.end).toBeGreaterThan(region!.start)
  }
  expect(near.laneLinksFetchSpecs.map(s => s.regions)).toEqual([
    near.laneWindows.get(B)!.regions,
  ])

  // two million bp past every span: nothing on screen, so nothing fetched
  const far = await spannedDisplay({
    region: { start: 0, end: 5_000_000 },
    bpPerPx: 1,
    offsetPx: 2_000_000,
    features: [],
  })
  expect(far.laneWindows.has(B)).toBe(false)
  expect(far.laneWindows.has(C)).toBe(false)
  expect(far.laneLinksFetchSpecs).toEqual([])
})

/** a lane's px for one base, on screen */
function basePx(
  display: MultiWaySyntenyDisplayModel,
  name: string,
  refName: string,
  bp: number,
) {
  return screenSpan(display, name, { refName, start: bp, end: bp + 1 })[0]
}

test("rows pivot on the displayed region holding the anchor span's start, or line up with the anchor's drawn bases where none holds it", async () => {
  const display = await spannedDisplay({ features: [] })
  const view = display.lgv
  const regions = (...pairs: [number, number][]) => {
    view.setDisplayedRegions(
      pairs.map(([start, end]) => ({
        refName: 'ctgA',
        start,
        end,
        assemblyName: A,
      })),
    )
    view.zoomTo(10)
    view.scrollTo(0)
  }
  // a later region of the same contig holds the start
  regions([0, 500], [900, 50_000])
  expect(basePx(display, B, 'ctgB', 5000)).toBeCloseTo(
    basePx(display, A, 'ctgA', 1000),
    6,
  )
  // the start sits in the gap between regions: the anchor draws from 1,500,
  // and B's base 500 bp into its span sits there
  regions([0, 500], [1500, 50_000])
  expect(basePx(display, B, 'ctgB', 5500)).toBeCloseTo(
    basePx(display, A, 'ctgA', 1500),
    6,
  )
  expect(basePx(display, B, 'ctgB', 7000)).toBeCloseTo(
    basePx(display, A, 'ctgA', 3000 - 1),
    0,
  )
})

test('a span that cannot draw as written is named in the notices, and draws no line where its contig is not there', async () => {
  const display = await spannedDisplay({
    spans: {
      [A]: 'ctgA:1,001-3,000[rev]',
      // ctgB ends at 50,000
      [B]: 'ctgB:45,001-60,000',
      [C]: 'ctgZZZ:1-2,000,000',
      volvox_typo: 'ctgB:1-1,000',
    },
    features: [],
  })
  expect(display.notices).toEqual([
    "rows.spans.volvox: [rev] is ignored on the anchor, whose orientation is the view's",
    "rows.spans.volvox_random: runs past the end of ctgB at 50,000, where the row's line stops",
    'rows.spans.volvox_ins: volvox_ins has no contig ctgZZZ, so the row draws no line',
    'rows.spans.volvox_typo: no assembly, and no lane of this track, is named volvox_typo',
  ])
  expect(laneOf(display, B).sequence).toEqual({ start: 45_000, end: 50_000 })
  expect(laneOf(display, C).baseline).toEqual([])

  const offView = await spannedDisplay({
    spans: { ...SPANS, [A]: 'ctgB:1,001-3,000' },
    features: [],
  })
  expect(offView.notices).toEqual([
    "rows.spans: the anchor's span on ctgB is in no displayed region, so the spanned rows draw nothing here",
  ])
})

test('in a reversed view the sheet mirrors: rows line up at the anchor span start, on the right, and run leftward', async () => {
  const display = await spannedDisplay({ features: [] })
  const view = display.lgv
  view.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 50_000, assemblyName: A, reversed: true },
  ])
  view.zoomTo(10)
  view.scrollTo(4500)
  const start = basePx(display, A, 'ctgA', 1000)
  const end = basePx(display, A, 'ctgA', 2999)
  // the anchor's first base is right of its last
  expect(start).toBeGreaterThan(end)
  expect(basePx(display, B, 'ctgB', 5000)).toBeCloseTo(start, 6)
  expect(basePx(display, C, 'ctgC', 100)).toBeCloseTo(start, 6)
  // B's 4 kb run leftward from there at the anchor's bp per px
  expect(basePx(display, B, 'ctgB', 8999)).toBeCloseTo(
    start - 3999 / view.bpPerPx,
    6,
  )
})

test('no stripe runs past a row with a span, where lanes without one alternate', async () => {
  const rects = (display: MultiWaySyntenyDisplayModel) => {
    const { bandCell } = display
    return bandCell.kind === 'glyphs' ? bandCell.data.rectColors.length : 0
  }
  // the paper alone, then the paper and the second lane's stripe
  expect(rects(await spannedDisplay())).toBe(1)
  expect(rects(await spannedDisplay({ spans: {} }))).toBe(2)
})

test('under auto, a span naming the one mate genome of a track draws that genome as one row, its records on it', async () => {
  const display = await spannedDisplay({
    laneField: 'auto',
    trackAssemblyNames: [A, B],
    spans: { [A]: SPANS[A], [B]: SPANS[B] },
    sort: [],
  })
  expect(display.laneOrder).toEqual([A, B])
  expect(laneOf(display, B).placements.size).toBe(2)
  expect(laneOf(display, B).frame).toMatchObject({ refName: 'ctgB' })
})

test('under auto, a span naming a copy lane leaves the copies as lanes', async () => {
  const copy = `{${B}}ctgB`
  const display = await spannedDisplay({
    laneField: 'auto',
    trackAssemblyNames: [A, B],
    spans: { [A]: SPANS[A], [copy]: SPANS[B] },
    sort: [],
  })
  expect(display.laneOrder).toEqual([A, copy])
  expect(laneOf(display, copy).placements.size).toBe(2)
})

test('a span draws its row on a source declaring lanes, though the track lists others', async () => {
  const graph = {
    syntenyAdapter: { type: 'GbzBaseSyntenyAdapter' },
    spans: { [A]: SPANS[A], [C]: SPANS[C] },
    sort: [],
  }
  const display = await spannedDisplay({
    ...graph,
    trackAssemblyNames: [A, B],
  })
  expect(display.rowAssemblies).toEqual([B, C])
  expect(laneOf(display, C).frame).toMatchObject({ refName: 'ctgC' })
  expect(display.fetchLaneSelection).toEqual([B, C])
  display.setSelectedLanes([B])
  expect(display.rowAssemblies).toEqual([B])

  const reference = await spannedDisplay({ ...graph, trackAssemblyNames: [A] })
  expect(reference.rowAssemblies).toEqual([B, C])
  expect(reference.fetchLaneSelection).toBeUndefined()
})

test.each([
  ['chr1:1-100', 'chr1'],
  ['1:1-101', '1'],
  ['HLA-A*01:01:01:01:1-100', 'HLA-A*01:01:01:01'],
  ['HG002#1#chr6:28000000-34000000:1-100', 'HG002#1#chr6:28000000-34000000'],
])('a span %s reads its contig up to the last colon', (span, refName) => {
  expect(parseRowSpan(span)).toMatchObject({ refName, start: 0 })
  expect(parseRowSpan(`${span} [rev]`)).toMatchObject({
    refName,
    start: 0,
    reversed: true,
  })
})

test.each(['chr1', 'chr1:', 'chr1:100-1', ''])(
  'a span %s with no stretch on its contig does not read',
  span => {
    expect(typeof parseRowSpan(span)).toBe('string')
  },
)

test('flipping a view of two regions keeps the anchor base the spanned rows line up on', () => {
  const regions = [
    { refName: 'ctgA', start: 1000, end: 2000 },
    { refName: 'ctgA', start: 5000, end: 9000 },
  ]
  const flipped = regions.map(r => ({ ...r, reversed: true })).reverse()
  // no anchor span, one starting in a region, and one covering both
  for (const anchor of [
    undefined,
    { refName: 'ctgA', start: 6000, end: 7000 },
    { refName: 'ctgA', start: 0, end: 9000 },
  ]) {
    expect(rowSpanPivot(flipped, anchor)).toEqual(rowSpanPivot(regions, anchor))
  }
})
