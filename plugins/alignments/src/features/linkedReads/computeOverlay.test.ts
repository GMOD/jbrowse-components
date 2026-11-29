import {
  PAIR_DIRECTION_NUM,
  namesToBlock,
  readNameAt,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import { CUBIC_APEX_RATIO, adapterRefNameText, max } from '@jbrowse/core/util'
import {
  CONNECTOR_STRAIGHT,
  connectorMark,
  recordPath,
} from '@jbrowse/render-core/marks'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'

import { rgb255 } from '../../LinearAlignmentsDisplay/colorUtils.ts'
import { formatConnectorTooltip } from '../../LinearAlignmentsDisplay/components/tooltipUtils.ts'
import { makeTestPalette } from '../../LinearAlignmentsDisplay/testUtils.ts'

import type { CanonicalRefName } from '../arcs/arcTypes.ts'

// Distinguishable values, not makeTestPalette's all-zero default: the
// assertions below are that two SLOTS carry different colors, which every
// palette entry being [0,0,0] would satisfy vacuously.
const PALETTE = makeTestPalette({
  colorPairLR: [0.1, 0.1, 0.1],
  colorPairRL: [0.2, 0.2, 0.2],
  colorPairRR: [0.3, 0.3, 0.3],
  colorPairLL: [0.4, 0.4, 0.4],
  colorSupplementary: [0.5, 0.5, 0.5],
  colorSplitInversion: [0.6, 0.6, 0.6],
  colorThroughHidden: [0.7, 0.7, 0.7],
})
import { makePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { connectorColumns } from '../../connectionTables.ts'
import {
  arcCategoryColor,
  buildArcColorPalette,
} from '../../shaders/palettes.ts'
import { getArcLegendItems } from '../../shared/legendUtils.ts'
import { alignmentConnectorCurves } from '../../tablesGeometry.ts'
import {
  ARC_COLOR_INTERCHROM,
  ARC_COLOR_DEFAULT,
  ARC_COLOR_SPLIT_INV_LL,
  pairColorType,
} from '../arcs/arcColors.ts'
import {
  connectorCategories,
  connectorFilterOf,
  enumerateConnectorPairs,
  resolveConnectors,
} from './computeOverlay.ts'
import {
  buildConnectorFeeds,
  connectorInWindows,
  connectorInstance,
} from './connectorFeed.ts'

import type { SwatchCategory } from '../../LinearAlignmentsDisplay/colorUtils.ts'
import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { ColorPalette } from '../../shaders/colors.ts'
import type { ConnectionFilter } from '../../shared/types.ts'
import type { LinkedPair } from './compute.ts'
import type { LinkRegion } from '@jbrowse/render-core/marks'

// The connectors as the feed and the connector mark draw them, read back off
// the mark's own path: a straight one as `M x y L x y`, a curve as
// `M x y C ...`, and `dashed` where the painter set a line dash in its region.
// The region table is sampled from `bpToScreenX`, which every fixture here
// keeps linear.
function drawnConnectors(opts: {
  pairs: LinkedPair[]
  displayedRegions: { refName: string; reversed?: boolean }[]
  bpToScreenX: (
    refName: string,
    bp: number,
    index?: number,
  ) => number | undefined
  featureHeight: number
  featureSpacing: number
  pileupTopOffset: number
  pileupHeight: number
  dipFloorPx?: number
  scrollTop: number
  colors: ColorPalette
  labels?: Partial<Record<SwatchCategory, string>>
  regions?: LinkRegion[]
}) {
  const regions: LinkRegion[] =
    opts.regions ??
    opts.displayedRegions.map((r, i) => {
      const a = opts.bpToScreenX(r.refName, 0, i) ?? 0
      return {
        anchorPx: a,
        anchorBp: 0,
        signedPxPerBp: (opts.bpToScreenX(r.refName, 1, i) ?? 0) - a,
      }
    })
  const params = {
    regions,
    rowOffsetPx: opts.pileupTopOffset - opts.scrollTop + opts.featureHeight / 2,
    rowPitchPx: opts.featureHeight + opts.featureSpacing,
    arrowPx: 0,
  }
  const frame = { canvasWidth: 1e9, canvasHeight: 1e9 }
  const feeds = buildConnectorFeeds({
    ...opts,
    dipFloorPx: opts.dipFloorPx ?? Infinity,
  })
  return [...feeds].flatMap(([regionIdx, feed]) => {
    const block = canvasWideBlock(regionIdx, frame.canvasWidth)
    const painted = recordPath()
    let dashed = false
    painted.ctx.setLineDash = segments => {
      dashed ||= segments.length > 0
    }
    connectorMark.paintBlock(painted.ctx, feed.channels, block, frame, params)
    return feed.hits.flatMap((hit, i) => {
      const ink = connectorMark.ink!(feed.channels, block, frame, params, i)
      if (!ink) {
        return []
      }
      const n = ink.stroke!.d.match(/-?[\d.]+(e[-+]?\d+)?/g)!.map(Number)
      const [x0, y0, x1, y1, x2, y2, x3, y3] = n
      const bits = feed.channels.bits[i]!
      const color = feed.channels.color[i]!
      return {
        ...hit,
        d:
          bits & CONNECTOR_STRAIGHT
            ? `M ${x0} ${y0} L ${x3} ${y3}`
            : `M ${x0} ${y0} C ${x1} ${y1} ${x2} ${y2} ${x3} ${y3}`,
        stroke: `rgb(${color & 255},${(color >>> 8) & 255},${(color >>> 16) & 255})`,
        dashed,
        x1: x0,
        x2: x3,
      }
    })
  })
}

// The straight-line pass's records, as the display resolves them.
function linesOf(
  map: Parameters<typeof resolveConnectors>[0],
  canonicalRefName?: CanonicalRefName,
) {
  return resolveConnectors(map, {
    lines: true,
    canonicalRefName,
  }).lines
}

// Minimal PileupDataResult with only the fields drawnConnectors reads.
function makeData(opts: {
  names: string[]
  flags: number[]
  strands: number[]
  positions: number[][]
  ys: number[]
  orientations?: number[]
  // Only needed when one read's segments are split across two data objects (one
  // per displayedRegion): `dedupeByReadId` collapses same-id entries, so the two
  // halves have to carry the distinct ids a real fetch would give them.
  ids?: string[]
  // 1 where the read's mate is on another chromosome. Defaults to all-zero
  // rather than being left off: `readInterchrom` is a REQUIRED field of
  // `PileupDataResult` that the worker always emits, and omitting it here only
  // ever compiled because of the `as unknown as` cast below.
  interchrom?: number[]
  // Both OPTIONAL in the DTO and left absent unless a fixture asks, which is
  // what keeps the read-order sort and the SA walk out of every other test
  // here: clip-at-start-of-read is the axis a split read's segments chain on,
  // and the SA tag is the only statement of the segments no region fetched.
  clipAtStart?: number[]
  suppAlignments?: string[]
}): PileupDataResult {
  const n = opts.names.length
  const readPositions = new Uint32Array(n * 2)
  for (let i = 0; i < n; i++) {
    readPositions[i * 2] = opts.positions[i]![0]!
    readPositions[i * 2 + 1] = opts.positions[i]![1]!
  }
  return makePileupDataResult({
    ...namesToBlock(opts.names),
    readKeys: opts.ids ?? opts.names.map((_, i) => `id${i}`),
    readFlags: new Uint16Array(opts.flags),
    readStrands: new Int8Array(opts.strands),
    readPositions,
    readPairOrientations: Uint8Array.from(
      opts.orientations ?? new Array(n).fill(0),
    ),
    readYs: new Uint16Array(opts.ys),
    maxY: max(opts.ys, -1) + 1,
    readInterchrom: Uint8Array.from(opts.interchrom ?? opts.names.map(() => 0)),
    ...(opts.clipAtStart
      ? { readClipAtStart: Uint32Array.from(opts.clipAtStart) }
      : {}),
    ...(opts.suppAlignments ? { readSuppAlignments: opts.suppAlignments } : {}),
  })
}

const baseOpts = {
  displayedRegions: [{ refName: 'chr1' }],
  // Identity bp→screen so control-point math is checkable by hand.
  bpToScreenX: (_refName: string, bp: number) => bp,
  featureHeight: 10,
  featureSpacing: 2,
  pileupTopOffset: 0,
  pileupHeight: 200,
  scrollTop: 0,
}

// Parse `M sx1 sy1 C cp1x cp1y cp2x cp2y sx2 sy2`.
function controlPoints(d: string) {
  const n = String.raw`[-\d.]+`
  const re = new RegExp(
    `M (${n}) (${n}) C (${n}) (${n}) (${n}) (${n}) (${n}) (${n})`,
  )
  const m = re.exec(d)!
  const [, sx1, sy1, cp1x, cp1y, cp2x, cp2y, sx2, sy2] = m.map(Number)
  return {
    sx1: sx1!,
    sy1: sy1!,
    cp1x: cp1x!,
    cp1y: cp1y!,
    cp2x: cp2x!,
    cp2y: cp2y!,
    sx2: sx2!,
    sy2: sy2!,
  }
}

describe('connectors — split-read tangent direction', () => {
  // Mirrors BreakpointSplitView's AlignmentConnections (shared bezierTangentSign):
  // sx1 is segment1's read-trailing (3') edge, so its handle leaves along the
  // read's strand; sx2 is segment2's read-leading (5') edge, so for a split
  // junction its handle FLIPS and the curve folds back into the reversed segment
  // (it does not cut straight across). fwd primary → cp1x right; the rev
  // supplementary's 5' handle folds back the same way (right of sx2).
  it('fwd+rev split inversion: cp1x right of sx1, cp2x right of sx2', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sx1, cp1x, cp2x, sx2 } = controlPoints(arcs[0]!.d)
    expect(cp1x).toBeGreaterThan(sx1) // s1 = +1, trailing → right
    expect(cp2x).toBeGreaterThan(sx2) // s2 = -1, leading split → folds back right
  })

  it('rev+fwd split inversion: cp1x left of sx1, cp2x left of sx2', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [-1, 1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sx1, cp1x, cp2x, sx2 } = controlPoints(arcs[0]!.d)
    expect(cp1x).toBeLessThan(sx1) // s1 = -1, trailing → left
    expect(cp2x).toBeLessThan(sx2) // s2 = +1, leading split → folds back left
  })

  it('reverse-complemented region flips both handles', () => {
    // Same fwd+rev split as above (handles both head right), but the displayed
    // region is reversed, so screen-x is flipped and both handles flip with it.
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1', reversed: true }],
      bpToScreenX: (_refName: string, bp: number) => 1000 - bp,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sx1, cp1x, cp2x, sx2 } = controlPoints(arcs[0]!.d)
    expect(cp1x).toBeLessThan(sx1) // flipped from the non-reversed fwd case
    expect(cp2x).toBeLessThan(sx2) // flipped from the non-reversed split case
  })

  it('emits no NaN coordinates', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs[0]!.d).not.toMatch(/NaN/)
  })
})

describe('connectors — the arc band colors and labels', () => {
  // A connector paints as the arc over the same connection: an inversion
  // junction in the color of the pair class spanning it, named as the arc key
  // names it.
  const rr = rgb255(arcCategoryColor(PALETTE, 'pairRR'))
  const invLL = rgb255(arcCategoryColor(PALETTE, 'splitInvLL'))

  it("split inversion: the LL-type junction, in the LL pair's color", () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    expect(invLL).toBe(rgb255(arcCategoryColor(PALETTE, 'pairLL')))
    expect(arcs[0]!.stroke).toBe(invLL)
    expect(arcs[0]!.label).toBe('Split read (inversion, LL-type)')
  })

  it('RR pair: the RR color and label', () => {
    const data = makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, 1],
      orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.stroke).toBe(rr)
    expect(arcs[0]!.label).toBe('RR - Both mates reverse strand')
  })
})

describe('connectors — paired tangent direction', () => {
  // A mate link joins two 3' (trailing) edges, so neither handle is a 5' leading
  // edge and neither flips (unlike a split junction). Both handles leave along
  // their read's strand — for an aberrant same-strand (RR) pair that means both
  // point right, the consistent oval the breakpoint view also draws.
  it('aberrant RR pair: both handles leave along strand, no fold-back', () => {
    const data = makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, 1],
      orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sx1, cp1x, cp2x, sx2 } = controlPoints(arcs[0]!.d)
    expect(cp1x).toBeGreaterThan(sx1) // s1 = +1 → right
    expect(cp2x).toBeGreaterThan(sx2) // s2 = +1, paired (no flip) → right
  })
})

describe('connectors — discordant curves dip', () => {
  it('flattens a maps-back loop with its ends when zoomed out', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, 1],
      positions: [
        [300, 600],
        [200, 500],
      ],
      ys: [0, 0],
    })
    const [loop] = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      bpToScreenX: (_refName: string, bp: number) => bp / 200,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    const { sx1, sy1, cp1y, sx2 } = controlPoints(loop!.d)
    expect(Math.abs(sx2 - sx1)).toBeCloseTo(2)
    expect((cp1y - sy1) * CUBIC_APEX_RATIO).toBeCloseTo(0.5)
  })

  // The shape language is shared with BreakpointSplitView: a plain line is a
  // normal-orientation pair, a curve below the reads is a discordant one. Every
  // pair that gets a curve here is discordant (normal ones take the line
  // branch), so every curve dips — larger y is down the screen.
  it('a split inversion bows below both of its endpoints', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 0],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sy1, cp1y, cp2y, sy2 } = controlPoints(arcs[0]!.d)
    expect(cp1y).toBeGreaterThan(sy1)
    expect(cp2y).toBeGreaterThan(sy2)
  })

  it('an aberrant RR pair dips too, not just split reads', () => {
    const data = makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, 1],
      orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 0],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(1)
    const { sy1, cp1y, cp2y, sy2 } = controlPoints(arcs[0]!.d)
    expect(cp1y).toBeGreaterThan(sy1)
    expect(cp2y).toBeGreaterThan(sy2)
  })

  // The depth is the mark's one free channel, so it has to say how big the event
  // is and not how much screen it happens to cover. Keyed on the endpoints' pixel
  // separation, as it was, this same event drew 55 px deep zoomed in and 7.5 px
  // deep zoomed out. Zoomed out far enough that a quarter of its ends'
  // separation is less than that depth, the dip shrinks to that quarter and
  // flattens.
  it('dips the same depth for one event at every zoom its ends are wide enough for', () => {
    const data = makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, 1],
      orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
      positions: [
        [1000, 1100],
        [21_000, 21_100],
      ],
      ys: [0, 0],
    })
    const curveAt = (bpPerPx: number) => {
      const arcs = drawnConnectors({
        colors: PALETTE,
        ...baseOpts,
        bpToScreenX: (_refName: string, bp: number) => bp / bpPerPx,
        pairs: enumerateConnectorPairs(new Map([[0, data]])),
      })
      const { sx1, sy1, cp1y, sx2 } = controlPoints(arcs[0]!.d)
      return {
        depth: cp1y - sy1,
        apex: (cp1y - sy1) * CUBIC_APEX_RATIO,
        width: Math.abs(sx2 - sx1),
      }
    }
    const zoomedIn = curveAt(1).depth
    expect(curveAt(20).depth).toBeCloseTo(zoomedIn)
    for (const bpPerPx of [400, 2000]) {
      const { apex, width } = curveAt(bpPerPx)
      expect(apex).toBeCloseTo(width / 4)
      expect(apex).toBeLessThan(zoomedIn * CUBIC_APEX_RATIO)
    }
  })

  it('scales the dip to the band, overshooting the clip by at most a row', () => {
    const arcsFor = (positions: [number, number][], pileupHeight: number) =>
      drawnConnectors({
        colors: PALETTE,
        ...baseOpts,
        pileupHeight,
        pairs: enumerateConnectorPairs(
          new Map([
            [
              0,
              makeData({
                names: ['p', 'p'],
                flags: [
                  SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
                  SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
                ],
                strands: [1, 1],
                orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
                positions,
                ys: [0, 0],
              }),
            ],
          ]),
        ),
      })
    // A five-read pileup is the regime the previous rule failed in: it drew a
    // 55 px apex under a ~54 px band, and the section's clip cut the curve into
    // a tick.
    for (const pileupHeight of [12, 54, 200]) {
      for (const far of [3000, 21_000, 201_000, 901_000]) {
        const arcs = arcsFor(
          [
            [1000, 1100],
            [far, far + 100],
          ],
          pileupHeight,
        )
        const { sy1, cp1y } = controlPoints(arcs[0]!.d)
        // the apex, not the control point, is the ink the clip has to hold
        // What this pins is that the band reaches the law — not that the ink
        // lands inside the clip, which it does not: the depth is measured from
        // the read's own row while the band is measured from its top, so the
        // curve passes the clip by that row's offset. See discordantDip.ts.
        expect((cp1y - sy1) * CUBIC_APEX_RATIO).toBeLessThanOrEqual(
          pileupHeight,
        )
      }
    }
  })
})

describe('dipFloorPx', () => {
  // Three rows of 12 px, the last read's row centred at 29.
  const pileupHeight = 36
  const rrPair = (ys: [number, number]) =>
    makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, 1],
      orientations: [PAIR_DIRECTION_NUM.RR, PAIR_DIRECTION_NUM.RR],
      positions: [
        [1000, 1100],
        [21_000, 21_100],
      ],
      ys,
    })
  const mapsBack = makeData({
    names: ['r', 'r'],
    flags: [0, SAM_FLAG_SUPPLEMENTARY],
    strands: [1, 1],
    positions: [
      [300, 600],
      [200, 500],
    ],
    ys: [2, 2],
  })
  const apexFor = (data: PileupDataResult, dipFloorPx?: number) => {
    const [arc] = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pileupHeight,
      dipFloorPx,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    const { sy1, sy2, cp1y } = controlPoints(arc!.d)
    const lower = Math.max(sy1, sy2)
    return lower + (cp1y - lower) * CUBIC_APEX_RATIO
  }

  it('lets a curve on the last row dip past its band', () => {
    expect(apexFor(rrPair([2, 2]))).toBeGreaterThan(pileupHeight)
    expect(apexFor(mapsBack)).toBeGreaterThan(pileupHeight)
  })

  // Half the 9 px between the row's centre and the floor, less the stroke's 2.
  it('flattens a curve to half the room above the floor', () => {
    expect(apexFor(rrPair([2, 2]), 40)).toBeCloseTo(33.5)
    expect(apexFor(mapsBack, 40)).toBeCloseTo(33.5)
  })

  it('keeps flattened rows apart, in row order', () => {
    const upper = apexFor(rrPair([1, 1]), 40)
    expect(upper).toBeCloseTo(27.5)
    expect(upper).toBeLessThan(apexFor(rrPair([2, 2]), 40))
  })

  it('draws a curve with no room left as flat as its row', () => {
    expect(apexFor(rrPair([2, 2]), 20)).toBeCloseTo(29)
  })

  it('leaves a curve that ends above the floor alone', () => {
    expect(apexFor(rrPair([0, 0]), 400)).toBe(apexFor(rrPair([0, 0])))
  })
})

describe('connectors — one refName displayed twice', () => {
  // A derivative allele laid out in one row is an ordered list of reference
  // intervals, and a foldback puts the same arm in that list twice, OVERLAPPING
  // itself. Both regions then contain either endpoint of the junction between
  // them, so a refName-only projection resolves both ends into region 0 and the
  // junction — the whole point of the layout — draws as a zero-length arc.
  //
  // Disjoint windows on one refName (collapsed introns) are not affected: the
  // coordinate alone picks the region out. Only overlap needs the index.
  const REGIONS = [
    { refName: 'chr3', start: 1000, end: 3000, screenOffset: 0 },
    { refName: 'chr3', start: 2000, end: 3000, screenOffset: 2000 },
  ]

  // Stands in for makeBpToScreenX: prefer the pinned region, fall back to the
  // first region containing the coordinate, exactly as view.bpToPx does.
  function bpToScreenX(
    refName: string,
    bp: number,
    displayedRegionIndex?: number,
  ) {
    const at = (i: number) => {
      const r = REGIONS[i]
      return r && r.refName === refName && bp >= r.start && bp <= r.end
        ? bp - r.start + r.screenOffset
        : undefined
    }
    return (
      (displayedRegionIndex === undefined
        ? undefined
        : at(displayedRegionIndex)) ??
      REGIONS.map((_, i) => at(i)).find(x => x !== undefined)
    )
  }

  // One split read: its primary was fetched in region 0, its supplementary in
  // region 1. Both alignments sit at coordinates the two regions share.
  const primary = makeData({
    names: ['r'],
    ids: ['r-primary'],
    flags: [0],
    strands: [1],
    positions: [[2400, 2500]],
    ys: [0],
  })
  const supplementary = makeData({
    names: ['r'],
    ids: ['r-supplementary'],
    flags: [SAM_FLAG_SUPPLEMENTARY],
    strands: [-1],
    positions: [[2600, 2700]],
    ys: [0],
  })
  const pairs = enumerateConnectorPairs(
    new Map([
      [0, primary],
      [1, supplementary],
    ]),
  )

  it('draws each endpoint in the region it was fetched from', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: REGIONS,
      bpToScreenX,
      regions: REGIONS.map(r => ({
        anchorPx: r.screenOffset,
        anchorBp: r.start,
        signedPxPerBp: 1,
      })),
      pairs,
    })
    expect(arcs).toHaveLength(1)
    const { sx1, sx2 } = controlPoints(arcs[0]!.d)
    // region 0 spans screen [0, 2000), region 1 spans [2000, 3000]
    expect(sx1).toBeLessThan(2000)
    expect(sx2).toBeGreaterThanOrEqual(2000)
  })
})

// A long read fetched in one displayed region can run past its end, so the
// junction at its trailing edge lies in the next region. Placed through the
// region it was fetched in, that end extrapolates off its region's edge, a
// hook where the junction is not.
describe('connectors — an end past the region its read was fetched in', () => {
  const displayedRegions = [
    { refName: 'chr3', start: 1000, end: 3000 },
    { refName: 'chr3', start: 3000, end: 5000 },
  ]
  // region 1 starts 100 px past region 0's end
  const regions = [
    { anchorPx: 0, anchorBp: 1000, signedPxPerBp: 1 },
    { anchorPx: 2100, anchorBp: 3000, signedPxPerBp: 1 },
  ]
  const primary = makeData({
    names: ['r'],
    ids: ['r-primary'],
    flags: [0],
    strands: [1],
    positions: [[1500, 3200]],
    ys: [0],
    clipAtStart: [0],
  })
  const supplementary = makeData({
    names: ['r'],
    ids: ['r-supplementary'],
    flags: [SAM_FLAG_SUPPLEMENTARY],
    strands: [-1],
    positions: [[4000, 4100]],
    ys: [1],
    clipAtStart: [1700],
  })

  it('places the end through the region that holds its bp', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions,
      regions,
      pairs: enumerateConnectorPairs(
        new Map([
          [0, primary],
          [1, supplementary],
        ]),
      ),
    })
    expect(arcs).toHaveLength(1)
    // bp 3200 is 200 bp into region 1, not 2200 bp past region 0's start
    expect(arcs[0]!.x1).toBe(2300)
  })

  // the next window is another chromosome, so no region holds the overhang
  it('ends at its own region edge where no region holds its bp', () => {
    const otherChromosome = [
      { refName: 'chr3', start: 1000, end: 3000 },
      { refName: 'chr7', start: 3000, end: 5000 },
    ]
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: otherChromosome,
      regions,
      pairs: enumerateConnectorPairs(
        new Map([
          [0, primary],
          [1, supplementary],
        ]),
      ),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.x1).toBe(2000)
  })
})

describe('connectors — exclusions', () => {
  // Normal-orientation within-region pairs are drawn by the GPU/Canvas2D
  // straight-line pass, so the connector mark must not duplicate them.
  it('excludes normal within-region paired reads', () => {
    const data = makeData({
      names: ['p', 'p'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 0],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
    })
    expect(arcs).toHaveLength(0)
  })

  it('skips pairs whose endpoints fall outside the displayed regions', () => {
    const data = makeData({
      names: ['r', 'r'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [100, 200],
        [300, 400],
      ],
      ys: [0, 1],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      pairs: enumerateConnectorPairs(new Map([[0, data]])),
      regions: [],
    })
    expect(arcs).toHaveLength(0)
  })
})

// What `enumerateConnectorPairs` returns IS what the overlay draws, so the two
// consumers (the arc emitter and the legend) never re-derive the skip rule — and
// the memoized list doesn't carry every ordinary pair at depth for both of them
// to throw away.
describe('enumerateConnectorPairs — the list is what gets drawn', () => {
  it('drops normal-orientation pairs wholly inside one region', () => {
    // An ordinary LR pair: the GPU / Canvas2D line pass owns it.
    const normalPair = makeData({
      names: ['p', 'p'],
      ids: ['p1', 'p2'],
      flags: [
        SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
        SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      ],
      strands: [1, -1],
      positions: [
        [100, 200],
        [600, 700],
      ],
      orientations: [PAIR_DIRECTION_NUM.LR, PAIR_DIRECTION_NUM.LR],
      ys: [0, 0],
    })
    expect(enumerateConnectorPairs(new Map([[0, normalPair]]))).toHaveLength(0)
  })

  // A PAF/synteny block has no QNAME, and LGVSyntenyDisplay runs this same
  // overlay. Bucketed under '' they were one read's segment chain, so N blocks
  // produced N-1 junctions between features that share nothing.
  it('never connects nameless features to each other', () => {
    const blocks = makeData({
      names: ['', '', ''],
      ids: ['block-a', 'block-b', 'block-c'],
      flags: [0, 0, 0],
      strands: [1, 1, -1],
      positions: [
        [100, 200],
        [5000, 5100],
        [900_000, 900_100],
      ],
      ys: [0, 1, 2],
    })
    expect(enumerateConnectorPairs(new Map([[0, blocks]]))).toHaveLength(0)
  })
})

// COLO829 tumour ONT chain 1, the shape it takes in a chr3-only view: one
// unpaired read leaves chr3 forward, hops 199bp on chr10 and 183bp on chr12, and
// lands back on chr3 reversed. The two chr3 arms OVERLAP, so that view fetches
// both and neither of the two middle segments — leaving the arms read-adjacent on
// screen and 382bp apart on the molecule. Joining them solid is a false
// inversion, indistinguishable from a real one.
describe('enumerateConnectorPairs — a junction across segments nothing fetched', () => {
  // `refName,pos(1-based),strand,CIGAR,mapQ,NM` — the read's four segments as its
  // own SA tags state them. Each fetched segment's tag lists the other three.
  const CHR3_FWD = 'chr3,25359069,+,500M882S,60,0'
  const CHR10 = 'chr10,600001,+,500S199M683S,60,0'
  const CHR12 = 'chr12,700001,+,699S183M500S,60,0'
  const CHR3_REV = 'chr3,25358612,-,500M882S,60,0'

  const foldback = makeData({
    names: ['chain1', 'chain1'],
    ids: ['chain1-primary', 'chain1-supp'],
    flags: [0, SAM_FLAG_SUPPLEMENTARY],
    strands: [1, -1],
    positions: [
      [25_359_068, 25_359_568],
      [25_358_611, 25_359_111],
    ],
    // Read order, which for a foldback is not genomic order: the reverse arm's
    // 882 clipped bases at the start of the read are the three segments before
    // it, two of which no region fetched.
    clipAtStart: [0, 882],
    suppAlignments: [
      [CHR10, CHR12, CHR3_REV].join(';'),
      [CHR3_FWD, CHR10, CHR12].join(';'),
    ],
    ys: [0, 1],
  })
  const sections = new Map([[0, foldback]])
  const identity = adapterRefNameText

  it('names the hidden loci in read order, once per hop', () => {
    const pairs = enumerateConnectorPairs(sections, identity)
    expect(pairs).toHaveLength(1)
    expect(pairs[0]!.hiddenSegmentsBetween).toEqual([
      {
        refName: 'chr10',
        start: 600_000,
        end: 600_199,
        loc: 'chr10:600,001-600,199',
      },
      {
        refName: 'chr12',
        start: 700_000,
        end: 700_183,
        loc: 'chr12:700,001-700,183',
      },
    ])
  })

  it('draws the arc solid and names the loci in its hover', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }],
      pairs: enumerateConnectorPairs(sections, identity),
    })
    expect(arcs).toHaveLength(1)
    // The connector is real, only its directness is not, so the geometry
    // holds; the class its ends would take is not one the read states, so the
    // hover leads with the key's row, as the color does, and names the loci.
    expect(arcs[0]!.d).toMatch(/^M 25359568 5 C .* 25359111 17$/)
    expect(arcs[0]!.label).toBe(
      'Split read (skips parts aligned outside this view)',
    )
    expect(arcs[0]!.dashed).toBe(false)
    expect(formatConnectorTooltip(arcs[0]!, () => undefined).lines).toEqual([
      'Split read (skips parts aligned outside this view)',
      'skipped parts: chr10:600,001-600,199, chr12:700,001-700,183',
      'ends relate as: inversion, LL-type',
    ])
  })

  // The unseen segments are what the junction's class turns on, so it paints
  // the one through-hidden neutral rather than any class color.
  it('paints the junction the through-hidden neutral, not its class color', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }],
      pairs: enumerateConnectorPairs(sections, identity),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.stroke).toBe(rgb255(PALETTE.colorThroughHidden))
    expect(arcs[0]!.stroke).not.toBe(
      rgb255(arcCategoryColor(PALETTE, 'splitInvLL')),
    )
  })

  // The SA tag names chromosomes in the BAM's own spelling. Reported raw, a
  // tooltip sends the reader to a refName the view does not have.
  it('reports the loci in the assembly-canonical spelling', () => {
    const pairs = enumerateConnectorPairs(sections, refName =>
      adapterRefNameText(refName).replace('chr', ''),
    )
    expect(pairs[0]!.hiddenSegmentsBetween).toEqual([
      expect.objectContaining({ refName: '10', loc: '10:600,001-600,199' }),
      expect.objectContaining({ refName: '12', loc: '12:700,001-700,183' }),
    ])
  })

  // A junction whose flanking segments really are read-adjacent says nothing —
  // the SA tag lists both of them, and neither is BETWEEN the two.
  it('marks nothing when the read has no unfetched segment', () => {
    const twoSegments = makeData({
      names: ['chain2', 'chain2'],
      ids: ['chain2-primary', 'chain2-supp'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, -1],
      positions: [
        [25_359_068, 25_359_568],
        [25_358_611, 25_359_111],
      ],
      clipAtStart: [0, 500],
      suppAlignments: [
        'chr3,25358612,-,500M500S,60,0',
        'chr3,25359069,+,500M500S,60,0',
      ],
      ys: [0, 1],
    })
    const pairs = enumerateConnectorPairs(new Map([[0, twoSegments]]), identity)
    expect(pairs).toHaveLength(1)
    expect(pairs[0]!.hiddenSegmentsBetween).toBeUndefined()
    const [arc] = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }],
      pairs,
    })
    expect(arc!.hiddenSegmentsBetween).toBeUndefined()
    expect(arc!.label).toBe('Split read (inversion, LL-type)')
    expect(arc!.stroke).toBe(rgb255(arcCategoryColor(PALETTE, 'splitInvLL')))
  })

  // Ends on two chromosomes relate only by crossing them, which the class
  // line would not add to the loci, so the hover leaves it out.
  it('states no relation for ends on two chromosomes', () => {
    const chr3Arm = makeData({
      names: ['chain3'],
      ids: ['chain3-primary'],
      flags: [0],
      strands: [1],
      positions: [[25_359_068, 25_359_568]],
      clipAtStart: [0],
      suppAlignments: [[CHR10, 'chr12,700001,+,699S183M500S,60,0'].join(';')],
      ys: [0],
    })
    const chr12Arm = makeData({
      names: ['chain3'],
      ids: ['chain3-supp'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [1],
      positions: [[700_000, 700_183]],
      clipAtStart: [699],
      suppAlignments: [[CHR3_FWD, CHR10].join(';')],
      ys: [0],
    })
    const [arc] = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }, { refName: 'chr12' }],
      pairs: enumerateConnectorPairs(
        new Map([
          [0, chr3Arm],
          [1, chr12Arm],
        ]),
        identity,
        i => ['chr3', 'chr12'][i],
      ),
    })
    expect(formatConnectorTooltip(arc!, () => undefined).lines).toEqual([
      'Split read (skips parts aligned outside this view)',
      'skipped parts: chr10:600,001-600,199',
    ])
  })

  // Without a normalizer no junction reports hidden segments.
  it('skips the walk when no normalizer is passed', () => {
    expect(
      enumerateConnectorPairs(sections)[0]!.hiddenSegmentsBetween,
    ).toBeUndefined()
  })
})

// Chain layout puts a chain's alignments on one row across displayed regions but
// its connecting-line pass is per region, so nothing joins them. This overlay is
// the only pass that resolves both ends.
const chr1chr2 = (i: number) => ['chr1', 'chr2'][i]

function straddling(...args: Parameters<typeof enumerateConnectorPairs>) {
  return enumerateConnectorPairs(...args).filter(
    ({ e1, e2 }) => e1.displayedRegionIndex !== e2.displayedRegionIndex,
  )
}

describe('a connector straddling two displayed regions', () => {
  // A split read whose supplementary was fetched in region 1, plus a second read
  // wholly inside region 0 whose junction the per-region line already draws.
  const inRegion0 = makeData({
    names: ['r', 'w', 'w'],
    ids: ['r-primary', 'w-primary', 'w-supplementary'],
    flags: [0, 0, SAM_FLAG_SUPPLEMENTARY],
    strands: [1, 1, -1],
    positions: [
      [2400, 2500],
      [100, 200],
      [300, 400],
    ],
    ys: [0, 1, 1],
  })
  const inRegion1 = makeData({
    names: ['r'],
    ids: ['r-supplementary'],
    flags: [SAM_FLAG_SUPPLEMENTARY],
    strands: [1],
    positions: [[9000, 9100]],
    ys: [0],
  })
  const twoRegions = new Map([
    [0, inRegion0],
    [1, inRegion1],
  ])

  it('is enumerated beside the pairs inside one region', () => {
    expect(enumerateConnectorPairs(twoRegions)).toHaveLength(2)
    const cross = straddling(twoRegions)
    expect(cross).toHaveLength(1)
    expect(cross[0]!.e1.displayedRegionIndex).toBe(0)
    expect(cross[0]!.e2.displayedRegionIndex).toBe(1)
  })

  it('draws the straddling co-linear split as a straight line', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1' }, { refName: 'chr1' }],
      pairs: straddling(twoRegions),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.d).toMatch(/^M [\d.]+ [\d.]+ L /)
  })

  it('draws a same-strand split between two chromosomes along its row', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1' }, { refName: 'chr2' }],
      pairs: straddling(twoRegions, undefined, chr1chr2),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.d).toBe('M 2500 5 L 9000 5')
    expect(arcs[0]!.label).toBe('Inter-chromosomal')
  })

  it('dips an inverted split between two chromosomes', () => {
    const inverted = makeData({
      names: ['r'],
      ids: ['r-supplementary'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [-1],
      positions: [[9000, 9100]],
      ys: [0],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1' }, { refName: 'chr2' }],
      pairs: straddling(
        new Map([
          [0, inRegion0],
          [1, inverted],
        ]),
        undefined,
        chr1chr2,
      ),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.label).toBe('Inter-chromosomal')
    const { sy1, cp1y, cp2y } = controlPoints(arcs[0]!.d)
    expect(cp1y).toBeGreaterThan(sy1)
    expect(cp2y).toBeGreaterThan(sy1)
  })

  // A fusion onto a minus-strand partner, viewed with that partner's region
  // flipped: both segments point right on screen, so the molecule reads
  // straight across the seam, in the inter-chromosomal color its arc takes.
  it('draws an inverted split straight when one partner region is flipped', () => {
    const inverted = makeData({
      names: ['r'],
      ids: ['r-supplementary'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [-1],
      positions: [[9000, 9100]],
      ys: [0],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [
        { refName: 'chr1' },
        { refName: 'chr2', reversed: true },
      ],
      pairs: straddling(
        new Map([
          [0, inRegion0],
          [1, inverted],
        ]),
        undefined,
        chr1chr2,
      ),
    })
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.d).toMatch(/^M [\d.]+ 5 L [\d.]+ 5$/)
    expect(arcs[0]!.label).toBe('Inter-chromosomal')
  })

  const dips = (d: string) => {
    const { sy1, cp1y, cp2y } = controlPoints(d)
    return cp1y > sy1 && cp2y > sy1
  }

  // Alignments on chr1, chr2, then chr1 again left of the first, all on the
  // chain's one row.
  it('dips a same-strand junction whose line would cross its own alignments', () => {
    const chr1 = makeData({
      names: ['f', 'f'],
      ids: ['f-a', 'f-c'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, 1],
      positions: [
        [1000, 1100],
        [500, 600],
      ],
      ys: [0, 0],
      clipAtStart: [0, 200],
    })
    const chr2 = makeData({
      names: ['f'],
      ids: ['f-b'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [1],
      positions: [[5000, 5100]],
      ys: [0],
      clipAtStart: [100],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1' }, { refName: 'chr2' }],
      pairs: straddling(
        new Map([
          [0, chr1],
          [1, chr2],
        ]),
      ),
    })
    expect(arcs.find(a => a.x1 === 1100)!.d).toBe('M 1100 5 L 5000 5')
    expect(dips(arcs.find(a => a.x1 === 5100)!.d)).toBe(true)
  })

  // The same chain with both regions flipped: every segment still faces one
  // way, but screen order now runs right to left, so the chr1 to chr2 line is
  // the one that would cross the read's other chr1 alignment.
  it('finds the crossing in screen order when both regions are reversed', () => {
    const chr1 = makeData({
      names: ['f', 'f'],
      ids: ['f-a', 'f-c'],
      flags: [0, SAM_FLAG_SUPPLEMENTARY],
      strands: [1, 1],
      positions: [
        [1000, 1100],
        [500, 600],
      ],
      ys: [0, 0],
      clipAtStart: [0, 200],
    })
    const chr2 = makeData({
      names: ['f'],
      ids: ['f-b'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [1],
      positions: [[5000, 5100]],
      ys: [0],
      clipAtStart: [100],
    })
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [
        { refName: 'chr1', reversed: true },
        { refName: 'chr2', reversed: true },
      ],
      pairs: straddling(
        new Map([
          [0, chr1],
          [1, chr2],
        ]),
      ),
    })
    expect(dips(arcs.find(a => a.x1 === 1100)!.d)).toBe(true)
    expect(arcs.find(a => a.x1 === 5100)!.d).toBe('M 5100 5 L 500 5')
  })

  // Reversing chr2 alone puts the supplementary's 5' edge on its right, so the
  // line would cross it; flipping the whole view keeps the two ends facing.
  it('reads the crossing in screen order across reversed regions', () => {
    const primary = makeData({
      names: ['r'],
      ids: ['r-primary'],
      flags: [0],
      strands: [1],
      positions: [[2400, 2500]],
      ys: [0],
      clipAtStart: [0],
    })
    const supplementary = makeData({
      names: ['r'],
      ids: ['r-supplementary'],
      flags: [SAM_FLAG_SUPPLEMENTARY],
      strands: [1],
      positions: [[9000, 9100]],
      ys: [0],
      clipAtStart: [100],
    })
    const arcFor = (
      map: Map<number, PileupDataResult>,
      displayedRegions: { refName: string; reversed?: boolean }[],
    ) =>
      drawnConnectors({
        colors: PALETTE,
        ...baseOpts,
        displayedRegions,
        pairs: straddling(map),
      })[0]!
    const chr2Reversed = arcFor(
      new Map([
        [0, primary],
        [1, supplementary],
      ]),
      [{ refName: 'chr1' }, { refName: 'chr2', reversed: true }],
    )
    expect(dips(chr2Reversed.d)).toBe(true)
    const flipped = arcFor(
      new Map([
        [0, supplementary],
        [1, primary],
      ]),
      [
        { refName: 'chr2', reversed: true },
        { refName: 'chr1', reversed: true },
      ],
    )
    expect(flipped.d).toBe('M 2500 5 L 9000 5')
  })

  it('carries the read name and both endpoint xs for the overlay', () => {
    const arcs = drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr1' }, { refName: 'chr1' }],
      pairs: straddling(twoRegions),
    })
    expect(arcs[0]).toMatchObject({
      readName: 'r',
      id1: 'r-primary',
      id2: 'r-supplementary',
      x1: 2500,
      x2: 9000,
    })
  })
})

// A read that leaves chr3 forward, hops 199bp on chr10, and lands back on chr3
// forward 1.5kb on. The two chr3 arms are a normal-orientation pair in one
// region, which the straight-line pass would join solid as a plain deletion.
describe('a same-strand junction across segments nothing fetched', () => {
  const sameStrand = (ys: number[]) =>
    new Map([
      [
        0,
        makeData({
          names: ['chain3', 'chain3'],
          ids: ['chain3-primary', 'chain3-supp'],
          flags: [0, SAM_FLAG_SUPPLEMENTARY],
          strands: [1, 1],
          positions: [
            [1000, 1500],
            [3000, 3500],
          ],
          clipAtStart: [0, 699],
          suppAlignments: [
            'chr10,600001,+,500S199M500S,60,0;chr3,3001,+,699S500M,60,0',
            'chr3,1001,+,500M699S,60,0;chr10,600001,+,500S199M500S,60,0',
          ],
          ys,
        }),
      ],
    ])
  const identity = adapterRefNameText
  const arcOf = (ys: number[]) =>
    drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }],
      pairs: enumerateConnectorPairs(sameStrand(ys), identity),
    })

  it('leaves the straight-line pass for the overlay', () => {
    const map = sameStrand([0, 1])
    expect(linesOf(map).get(0)?.numLinkedReadLines).toBe(1)
    expect(linesOf(map, identity).size).toBe(0)
  })

  it('draws a solid straight line between rows, naming the loci', () => {
    const arcs = arcOf([0, 1])
    expect(arcs).toHaveLength(1)
    expect(arcs[0]!.d).toBe('M 1500 5 L 3000 17')
    expect(arcs[0]!.dashed).toBe(false)
    expect(formatConnectorTooltip(arcs[0]!, () => undefined).lines).toEqual([
      'Split read (skips parts aligned outside this view)',
      'skipped parts: chr10:600,001-600,199',
      'ends relate as: deletion-type',
    ])
  })

  // A chain puts both ends on one row, which no straight-line record shares,
  // so it runs along that row as any other same-strand junction does.
  it('draws a straight line along the row when both ends share it', () => {
    const [arc] = arcOf([2, 2])
    expect(arc!.d).toBe('M 1500 29 L 3000 29')
  })
})

// The key is built from the palette and labels the overlay itself draws with,
// so a color the reader met on screen is keyed by that same color.
describe('connectorCategories', () => {
  const labels = (colorTypes: number[]) =>
    getArcLegendItems(connectorCategories(colorTypes), PALETTE).map(
      i => i.label,
    )

  it('names the inter-chromosomal slot as the arc key does', () => {
    expect(labels([ARC_COLOR_INTERCHROM])).toEqual(['Inter-chromosomal'])
  })

  it('keys the connection colors in view in the arc key own words', () => {
    expect(
      labels([ARC_COLOR_SPLIT_INV_LL, pairColorType(3, 0, undefined)]),
    ).toEqual([
      'RR - Both mates reverse strand',
      'Split read (inversion, LL-type)',
    ])
  })

  // An LR pair and one whose orientation the worker never computed share the
  // arcs' baseline slot, so they key one row.
  it('keys one row per category, not one per connector kind', () => {
    const lr = pairColorType(1, 0, undefined)
    const unknown = pairColorType(0, 0, undefined)
    expect(labels([lr, unknown, ARC_COLOR_DEFAULT])).toEqual(['Normal'])
  })
})

// The `connection` filter fields as the connectors read them: the test the arc band
// applies to the same connection
describe('connectorFilterOf', () => {
  const first = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
  const second = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR
  // region 0 holds an ordinary pair `w`, one mate of `m` and the primary of
  // the split read `r`; region 1 the other mate and the supplementary. `m`'s
  // records name their mates on another chromosome where the regions' refNames
  // differ, as a real BAM's RNEXT does.
  const twoRegions = (mInterchrom: number) =>
    new Map([
      [
        0,
        makeData({
          names: ['w', 'w', 'm', 'r'],
          ids: ['w1', 'w2', 'm1', 'r-primary'],
          flags: [first, second, first, 0],
          strands: [1, -1, 1, 1],
          orientations: [PAIR_DIRECTION_NUM.LR, PAIR_DIRECTION_NUM.LR, 0, 0],
          positions: [
            [100, 200],
            [300, 400],
            [500, 600],
            [2400, 2500],
          ],
          ys: [0, 1, 2, 3],
          interchrom: [0, 0, mInterchrom, 0],
        }),
      ],
      [
        1,
        makeData({
          names: ['m', 'r'],
          ids: ['m2', 'r-supplementary'],
          flags: [second, SAM_FLAG_SUPPLEMENTARY],
          strands: [-1, 1],
          positions: [
            [9500, 9600],
            [9000, 9100],
          ],
          ys: [0, 1],
          interchrom: [mInterchrom, 0],
        }),
      ],
    ])

  function drawn(
    filter: Partial<ConnectionFilter>,
    {
      refNames = ['chr1', 'chr2'],
      belowFloor = () => new Set<string>(),
      mInterchrom = refNames[0] === refNames[1] ? 0 : 1,
    }: {
      refNames?: string[]
      belowFloor?: () => ReadonlySet<string>
      mInterchrom?: number
    } = {},
  ) {
    const { lines, overlayPairs } = resolveConnectors(twoRegions(mInterchrom), {
      lines: true,
      admits: connectorFilterOf(
        { minInterchromReads: 2, ...filter },
        i => refNames[i],
        belowFloor,
      ),
    })
    return {
      lines: lines.get(0)?.numLinkedReadLines ?? 0,
      curves: overlayPairs
        .map(({ e1 }) => readNameAt(e1.data, e1.readIdx))
        .toSorted(),
    }
  }

  test('unfiltered, every connection draws', () => {
    expect(drawn({})).toEqual({ lines: 1, curves: ['m', 'r'] })
  })

  test('interchrom takes both connections whose ends are on two contigs', () => {
    expect(drawn({ interchrom: 'exclude' })).toEqual({ lines: 1, curves: [] })
    expect(drawn({ interchrom: 'only' })).toEqual({
      lines: 0,
      curves: ['m', 'r'],
    })
  })

  test('two regions on one contig cross no chromosomes', () => {
    expect(
      drawn({ interchrom: 'exclude' }, { refNames: ['chr1', 'chr1'] }).curves,
    ).toEqual(['m', 'r'])
  })

  // a translocated mate's supplementary beside its partner: the records name
  // the mate on another chromosome, the connector paints inter-chromosomal,
  // and the filter takes it with the rest
  test('a mate link whose records name a mate elsewhere is inter-chromosomal on one contig', () => {
    expect(
      drawn(
        { interchrom: 'exclude' },
        { refNames: ['chr1', 'chr1'], mInterchrom: 1 },
      ).curves,
    ).toEqual(['r'])
  })

  test('a connector is never an off-screen mate', () => {
    expect(drawn({ offscreenMates: 'only' })).toEqual({ lines: 0, curves: [] })
    expect(drawn({ offscreenMates: 'exclude' })).toEqual(drawn({}))
  })

  test.each([
    ['the mate link', 1, 0, ['r']],
    ['the split read', 1, 1, ['m']],
  ])(
    'a connection across chromosomes from a MAPQ-0 record does not draw: %s',
    (_name, region, readIdx, curves) => {
      const data = twoRegions(1)
      data.get(region)!.readMapqs[readIdx] = 0
      const { overlayPairs } = resolveConnectors(data, {
        lines: true,
        admits: connectorFilterOf(
          { minInterchromReads: 2 },
          i => ['chr1', 'chr2'][i],
          () => new Set<string>(),
        ),
      })
      expect(
        overlayPairs
          .map(({ e1 }) => readNameAt(e1.data, e1.readIdx))
          .toSorted(),
      ).toEqual(curves)
    },
  )

  // the band refuses this pair by its records' RNEXT, so the connector, which
  // paints it inter-chromosomal by the same records, must refuse it too
  test('a mate link on one contig naming a mate elsewhere does not draw from a MAPQ-0 record', () => {
    const data = twoRegions(1)
    data.get(1)!.readMapqs[0] = 0
    const { overlayPairs } = resolveConnectors(data, {
      lines: true,
      admits: connectorFilterOf(
        { minInterchromReads: 2 },
        () => 'chr1',
        () => new Set<string>(),
      ),
    })
    expect(
      overlayPairs.map(({ e1 }) => readNameAt(e1.data, e1.readIdx)).toSorted(),
    ).toEqual(['r'])
  })

  test('the floor drops a mate link, and a split read is exempt', () => {
    expect(drawn({}, { belowFloor: () => new Set(['m', 'r']) })).toEqual({
      lines: 1,
      curves: ['r'],
    })
  })

  // chain layout runs no straight-line pass, and its overlay takes the filter
  test('the filter reaches the overlay with the straight-line pass off', () => {
    const curves = (filter: Partial<ConnectionFilter>) =>
      resolveConnectors(twoRegions(1), {
        lines: false,
        admits: connectorFilterOf(
          { minInterchromReads: 2, ...filter },
          i => ['chr1', 'chr2'][i],
          () => new Set(),
        ),
      })
        .overlayPairs.map(({ e1 }) => readNameAt(e1.data, e1.readIdx))
        .toSorted()
    expect(curves({})).toEqual(['m', 'r'])
    expect(curves({ interchrom: 'exclude' })).toEqual([])
  })

  test('a floor of 1 never asks for the band collection', () => {
    const belowFloor = jest.fn(() => new Set(['m']))
    expect(drawn({ minInterchromReads: 1 }, { belowFloor }).curves).toEqual([
      'm',
      'r',
    ])
    expect(belowFloor).not.toHaveBeenCalled()
  })
})

describe('connectorInWindows', () => {
  const regions = [
    { refName: 'ctgA', start: 15000, end: 20000 },
    { refName: 'ctgA', start: 30000, end: 33000 },
  ]
  const windows = [
    { start: 15000, end: 20000 },
    { start: 30000, end: 33000 },
  ]

  it('reaches the far window from an end stopped at its own region’s edge', () => {
    expect(
      connectorInWindows(
        { region: 0, x: 20000, x2Region: 1, x2: 30500 },
        regions,
        windows,
      ),
    ).toBe(true)
    expect(
      connectorInWindows(
        { region: 1, x: 30000, x2Region: 0, x2: 19500 },
        regions,
        windows,
      ),
    ).toBe(true)
  })

  it('leaves a connector in one region outside its window', () => {
    expect(
      connectorInWindows(
        { region: 0, x: 19200, x2Region: 0, x2: 19800 },
        regions,
        [{ start: 16000, end: 19000 }, windows[1]!],
      ),
    ).toBe(false)
  })

  it('reads a reversed region right to left', () => {
    const reversed = [regions[0]!, { ...regions[1]!, reversed: true }]
    expect(
      connectorInWindows(
        { region: 0, x: 20000, x2Region: 1, x2: 33000 },
        reversed,
        windows,
      ),
    ).toBe(false)
    expect(
      connectorInWindows(
        { region: 0, x: 20000, x2Region: 1, x2: 32000 },
        reversed,
        windows,
      ),
    ).toBe(true)
  })
})

// A foldback: forward to 2000, then back over 1200–1900 on the reverse strand.
describe('joins between two sub-rows of a stacked chain', () => {
  interface Piece {
    start: number
    end: number
    flags: number
    strand: number
    clip: number
    row: number
  }
  const chainOf = (pieces: Piece[], chained = true, name = 'fold') => {
    const data = makeData({
      names: pieces.map(() => name),
      ids: pieces.map((_, i) => `${name}-${i}`),
      flags: pieces.map(p => p.flags),
      strands: pieces.map(p => p.strand),
      positions: pieces.map(p => [p.start, p.end]),
      clipAtStart: pieces.map(p => p.clip),
      orientations: pieces.map(() => PAIR_DIRECTION_NUM.LR),
      ys: pieces.map(p => p.row),
    })
    return new Map([
      [
        0,
        chained
          ? { ...data, readChainIndices: new Uint32Array(pieces.length) }
          : data,
      ],
    ])
  }
  const arcsOf = (map: ReturnType<typeof chainOf>) =>
    drawnConnectors({
      colors: PALETTE,
      ...baseOpts,
      displayedRegions: [{ refName: 'chr3' }],
      pairs: enumerateConnectorPairs(map),
    })
  const foldback = (rows: number[], chained = true) =>
    chainOf(
      [
        { start: 1000, end: 2000, flags: 0, strand: 1, clip: 0, row: rows[0]! },
        {
          start: 1200,
          end: 1900,
          flags: SAM_FLAG_SUPPLEMENTARY,
          strand: -1,
          clip: 1000,
          row: rows[1]!,
        },
      ],
      chained,
    )

  it('turns at its first foot and runs along the row its read leaves empty', () => {
    const [arc] = arcsOf(foldback([1, 0]))
    expect(arc!.d).toBe('M 2000 17 C 2000 5 2000 5 1900 5')
  })

  it('runs along its first foot row where that row is empty between its feet', () => {
    const arcs = arcsOf(
      chainOf([
        { start: 1000, end: 2000, flags: 0, strand: 1, clip: 0, row: 0 },
        {
          start: 3000,
          end: 4000,
          flags: SAM_FLAG_SUPPLEMENTARY,
          strand: -1,
          clip: 1000,
          row: 1,
        },
        {
          start: 2200,
          end: 2800,
          flags: SAM_FLAG_SUPPLEMENTARY,
          strand: -1,
          clip: 2000,
          row: 1,
        },
      ]),
    )
    expect(arcs.find(a => a.x1 === 2000)!.d).toBe(
      'M 2000 5 C 4000 5 4000 5 4000 17',
    )
  })

  it('is still an elbow where both rows hold the read between its feet', () => {
    const arcs = arcsOf(
      chainOf([
        { start: 1000, end: 2000, flags: 0, strand: 1, clip: 0, row: 0 },
        {
          start: 1500,
          end: 5000,
          flags: SAM_FLAG_SUPPLEMENTARY,
          strand: -1,
          clip: 1000,
          row: 1,
        },
        {
          start: 3000,
          end: 6000,
          flags: SAM_FLAG_SUPPLEMENTARY,
          strand: 1,
          clip: 5000,
          row: 0,
        },
      ]),
    )
    expect(arcs.find(a => a.x1 === 2000)!.d).toBe(
      'M 2000 5 C 5000 5 5000 5 5000 17',
    )
  })

  it('joins a same-strand junction across sub-rows with an elbow, not the straight-line pass', () => {
    const map = chainOf([
      { start: 100, end: 400, flags: 0, strand: 1, clip: 0, row: 0 },
      {
        start: 1000,
        end: 3000,
        flags: SAM_FLAG_SUPPLEMENTARY,
        strand: 1,
        clip: 300,
        row: 1,
      },
      {
        start: 1200,
        end: 2900,
        flags: SAM_FLAG_SUPPLEMENTARY,
        strand: -1,
        clip: 2300,
        row: 0,
      },
    ])
    expect(linesOf(map).size).toBe(0)
    expect(arcsOf(map).find(a => a.x1 === 400)!.d).toBe(
      'M 400 5 C 1000 5 1000 5 1000 17',
    )
  })

  it('joins mates on two sub-rows with an elbow', () => {
    const R1 = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
    const R2 = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR
    const map = chainOf(
      [
        { start: 1000, end: 1150, flags: R1, strand: 1, clip: 0, row: 1 },
        { start: 1400, end: 1550, flags: R2, strand: -1, clip: 0, row: 0 },
      ],
      true,
      'pair',
    )
    expect(linesOf(map).size).toBe(0)
    const [arc] = arcsOf(map)
    expect(arc!.d).toBe('M 1150 17 C 1400 17 1400 17 1400 5')
  })

  // The COLO829 chr3:24.52 Mb shape: a long reverse arm on the upper row, the
  // read leaving it at its left end for a short forward piece on the lower
  // row at the far end.
  const foldont = () =>
    chainOf([
      { start: 1000, end: 5000, flags: 0, strand: -1, clip: 0, row: 0 },
      {
        start: 4500,
        end: 5100,
        flags: SAM_FLAG_SUPPLEMENTARY,
        strand: 1,
        clip: 4000,
        row: 1,
      },
    ])

  it('turns at an upper first foot and runs along the lower row where the upper one holds the read', () => {
    const [arc] = arcsOf(foldont())
    expect(arc!.d).toBe('M 1000 5 C 1000 17 1000 17 4500 17')
  })

  const tablesOf = (map: ReturnType<typeof chainOf>) => {
    const connected = enumerateConnectorPairs(map).map(pair => ({
      pair,
      placed: connectorInstance(pair, [{ refName: 'chr3' }], 200, 12, false)!,
    }))
    const { connectors } = connectorColumns(
      connected,
      buildArcColorPalette(PALETTE),
      PALETTE,
      () => 0,
    )
    const curves = alignmentConnectorCurves({
      pxPerBp: 1,
      featureHeight: 10,
      featureSpacing: 2,
      connectors,
    })
    return connectors.kind.map((kind, i) => ({
      kind,
      start: connectors.start[i],
      handles: [
        curves.handle[i],
        curves.handleRow[i],
        curves.endHandle[i],
        curves.endHandleRow[i],
      ],
    }))
  }

  it('reaches the tables naming the corner the browser draws, its handles on that corner', () => {
    expect(tablesOf(foldback([1, 0]))).toEqual([
      { kind: 'elbowAlongEndRow', start: 2000, handles: [2000, 0, 2000, 0] },
    ])
    expect(tablesOf(foldont())).toEqual([
      { kind: 'elbowAlongEndRow', start: 1000, handles: [1000, 1, 1000, 1] },
    ])
    expect(
      tablesOf(
        chainOf([
          { start: 1000, end: 2000, flags: 0, strand: 1, clip: 0, row: 0 },
          {
            start: 3000,
            end: 4000,
            flags: SAM_FLAG_SUPPLEMENTARY,
            strand: -1,
            clip: 1000,
            row: 1,
          },
          {
            start: 2200,
            end: 2800,
            flags: SAM_FLAG_SUPPLEMENTARY,
            strand: -1,
            clip: 2000,
            row: 1,
          },
        ]),
      ).find(c => c.start === 2000),
    ).toEqual({
      kind: 'elbowAlongRow',
      start: 2000,
      handles: [4000, 0, 4000, 0],
    })
  })

  it('still dips on one row', () => {
    const [arc] = arcsOf(foldback([0, 0]))
    expect(arc!.d).toMatch(/^M 2000 5 C /)
  })

  it('still curves between rows outside chain layout', () => {
    const [arc] = arcsOf(foldback([1, 0], false))
    expect(arc!.d).toMatch(/^M 2000 17 C /)
  })
})
