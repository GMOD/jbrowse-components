import {
  normalizedRgbToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { getOrCreate } from '@jbrowse/core/util/getOrCreate'
import { drawsFromFar, linkFeet } from '@jbrowse/render-core/marks'

import { arcCategoryColor } from '../../shaders/palettes.ts'
import { junctionColorClass } from './junctionClass.ts'

import type { ColorPalette } from '../../shaders/colors.ts'
import type { RegionInfo } from '../arcs/arcTypes.ts'
import type { MergedJunction } from './junctions.ts'
import type { LinkChannels } from '@jbrowse/render-core/marks'

export const JUNCTION_SIDES = ['up', 'down'] as const
export type JunctionSide = (typeof JUNCTION_SIDES)[number]

/**
 * The junctions marks: each side's junctions within one reference, then its
 * joins between two, whose dome has no genomic span to plot.
 */
export const JUNCTION_LANES = ['up', 'down', 'crossUp', 'crossDown'] as const
export type JunctionLane = (typeof JUNCTION_LANES)[number]

export const JUNCTION_LANE_SIDE = {
  up: 'up',
  down: 'down',
  crossUp: 'up',
  crossDown: 'down',
} as const satisfies Record<JunctionLane, JunctionSide>

/**
 * One region's junctions as the junctions marks read them: `up` rising, over
 * the coverage histogram or in the strip above it, and `down` hanging in the
 * strip below it, and `crossUp` and `crossDown` the same for a join between
 * two references, each ascending by count so a heavy junction paints over,
 * and takes the hover from, a light one near it in its lane. A side's joins
 * paint after its junctions within one reference, whatever their counts: the
 * two are separate marks, since only a join's dome is unvalued, a uniform of
 * the whole pass. A lane's `hits[i]` is the junction its channels' instance
 * `i` draws.
 */
export type JunctionsBandFeed = Record<
  JunctionLane,
  { channels: LinkChannels; hits: MergedJunction[] }
>

// Arc height follows the junction's genomic span on a fixed log scale, so it is
// zoom-invariant and independent of which other arcs are on screen.
const MIN_ARC_FRAC = 0.3
const MAX_ARC_FRAC = 0.95
const SPAN_REF_MIN_BP = 50
const SPAN_REF_MAX_BP = 100_000
const LOG_REF_MIN = Math.log(SPAN_REF_MIN_BP)
const LOG_REF_RANGE = Math.log(SPAN_REF_MAX_BP) - LOG_REF_MIN

/** A junction's apex as a fraction of its band, the `y` the marks plot on [0, 1]. */
export function junctionArcHeightFraction(genomicSpan: number) {
  const norm = Math.min(
    1,
    Math.max(
      0,
      (Math.log(Math.max(1, genomicSpan)) - LOG_REF_MIN) / LOG_REF_RANGE,
    ),
  )
  return MIN_ARC_FRAC + (MAX_ARC_FRAC - MIN_ARC_FRAC) * norm
}

/** The widest stroke the size scale passes through unclamped. */
export const JUNCTION_MAX_STROKE_PX = 6

/** The opacity of a `JUNCTION_MAX_STROKE_PX` stroke. */
export const JUNCTION_WIDEST_OPACITY = 0.55

/**
 * A junction's stroke in CSS px: a thinner one can be neither seen nor hovered.
 * Not configurable as `readConnections.encoding.strokeWidth` is: no reader has
 * asked, and the 1 px floor would stay under any written scale (ADR-295).
 */
export function junctionStrokeWidth(count: number) {
  return Math.min(
    JUNCTION_MAX_STROKE_PX,
    Math.max(1, 1.25 * Math.log10(count + 1)),
  )
}

/**
 * A junction's opacity: 1 at a 1 px stroke, falling with the stroke's width to
 * `JUNCTION_WIDEST_OPACITY`, so a light junction under a heavy one shows
 * through it and a 1 px one is not faded (ADR-295).
 */
export function junctionOpacity(count: number) {
  return (
    1 -
    ((1 - JUNCTION_WIDEST_OPACITY) * (junctionStrokeWidth(count) - 1)) /
      (JUNCTION_MAX_STROKE_PX - 1)
  )
}

class SideLanes {
  x: number[] = []
  x2: number[] = []
  x2Region: number[] = []
  y: number[] = []
  size: number[] = []
  color: number[] = []
  feet: number[] = []
  hits: MergedJunction[] = []

  channels(): LinkChannels {
    return {
      x: Uint32Array.from(this.x),
      x2: Uint32Array.from(this.x2),
      x2Region: Uint32Array.from(this.x2Region),
      y: Float32Array.from(this.y),
      size: Float32Array.from(this.size),
      color: Uint32Array.from(this.color),
      feet: Uint8Array.from(this.feet),
      count: this.x.length,
    }
  }
}

type RegionLanes = Record<JunctionLane, SideLanes>

function regionLanes(): RegionLanes {
  return {
    up: new SideLanes(),
    down: new SideLanes(),
    crossUp: new SideLanes(),
    crossDown: new SideLanes(),
  }
}

function feedOf(lanes: RegionLanes): JunctionsBandFeed {
  return {
    up: { channels: lanes.up.channels(), hits: lanes.up.hits },
    down: { channels: lanes.down.channels(), hits: lanes.down.hits },
    crossUp: { channels: lanes.crossUp.channels(), hits: lanes.crossUp.hits },
    crossDown: {
      channels: lanes.crossDown.channels(),
      hits: lanes.crossDown.hits,
    },
  }
}

export const EMPTY_JUNCTIONS_BAND_FEED = feedOf(regionLanes())

// Whether a breakend's foot has room to run in a region, past the base or two
// the halves of a panel split at the breakend share (`splitRegionAtPosition`).
function footHasRoom(r: RegionInfo, bp: number, foot: number) {
  return foot === 0 || (foot > 0 ? r.end > bp + 1 : r.start < bp - 1)
}

// The first displayed region holding `bp`, as `bpToPx` resolves a refName the
// view shows twice, unless it ends at the breakend and another holding it has
// room for `foot`. Indexed by refName, so a view of thousands of scaffolds
// costs a junction the regions of its own.
export function regionFinder(displayed: readonly RegionInfo[]) {
  const byRefName = new Map<string, RegionInfo[]>()
  for (const region of displayed) {
    getOrCreate(byRefName, region.refName, () => []).push(region)
  }
  return (refName: string, bp: number, foot = 0) => {
    const holding = byRefName
      .get(refName)
      ?.filter(r => bp >= r.start && bp <= r.end)
    return (holding?.find(r => footHasRoom(r, bp, foot)) ?? holding?.[0])
      ?.displayedRegionIndex
  }
}

const none = () => undefined

/**
 * Regions with each refName as the assembly names it (`canonical`), as a
 * read's or junction's ends are named: a view can spell a displayed region by
 * an alias.
 */
export function canonicalRegions<R extends { refName: string }>(
  regions: readonly R[],
  canonical: (refName: string) => string,
) {
  return regions.map(r => ({ ...r, refName: canonical(r.refName) }))
}

export type JunctionColors = Pick<
  ColorPalette,
  | 'colorFwdStrand'
  | 'colorRevStrand'
  | 'colorPairLR'
  | 'readCategoryColors'
  | 'colorThroughHidden'
>

// A splice junction is tinted like the reads supporting it, and an unstranded
// one takes the unpaired-read grey. A split junction takes its class's read-arc
// color in every `readConnections` color field (`junctionsConfigSchema`), and
// a gap deletion the deletion-type one. Opaque: the arc's own opacity is the
// feed's (`junctionOpacity`), so the legend, a count's mark and the tables
// keep the hue.
export function junctionColor(
  j: Pick<MergedJunction, 'strand' | 'kind'>,
  colors: JunctionColors,
) {
  const colorClass = junctionColorClass(j.kind)
  return normalizedRgbToABGR(
    ...(colorClass
      ? arcCategoryColor(colors, colorClass)
      : j.strand === 1
        ? colors.colorFwdStrand
        : j.strand === -1
          ? colors.colorRevStrand
          : colors.colorPairLR),
  )
}

/** A junction's feet as the link mark's `feet` lane packs them. */
export function junctionFeet(j: Pick<MergedJunction, 'feet'>) {
  return linkFeet(j.feet[0], j.feet[1])
}

/**
 * The displayed regions holding a junction's feet, its start's as `own` and
 * its end's as `far`. Undefined with a foot on no displayed region: the
 * junction has no pixel to hang from, and the band leaves it out.
 */
export function junctionFootRegions(
  j: Pick<MergedJunction, 'refName' | 'start' | 'endRefName' | 'end'> &
    Partial<Pick<MergedJunction, 'feet'>>,
  regionHolding: (
    refName: string,
    bp: number,
    foot?: number,
  ) => number | undefined,
) {
  const own = regionHolding(j.refName, j.start, j.feet?.[0])
  const far = regionHolding(j.endRefName, j.end, j.feet?.[1])
  return own !== undefined && far !== undefined ? { own, far } : undefined
}

/**
 * Whether the band hangs a junction: one within a reference where displayed
 * regions hold both its feet, and a join between references where loaded
 * regions do, so the floor has read the depth at each. A partner the view
 * displays but has not fetched draws nothing, as one it does not display.
 */
export function junctionHangs(
  displayed: readonly RegionInfo[],
  loaded: readonly RegionInfo[],
) {
  const onDisplayed = regionFinder(displayed)
  const onLoaded = regionFinder(loaded)
  return (
    j: Pick<MergedJunction, 'refName' | 'start' | 'endRefName' | 'end'>,
  ) =>
    junctionFootRegions(
      j,
      j.endRefName === j.refName ? onDisplayed : onLoaded,
    ) !== undefined
}

/** The lane a junction draws in, on the side the placement gives it. */
function laneOf(
  j: Pick<MergedJunction, 'refName' | 'endRefName'>,
  down: boolean,
) {
  return j.endRefName === j.refName
    ? down
      ? 'down'
      : 'up'
    : down
      ? 'crossDown'
      : 'crossUp'
}

const joinsLast = (j: Pick<MergedJunction, 'refName' | 'endRefName'>) =>
  j.endRefName === j.refName ? 0 : 1

/**
 * Junctions in the order the band paints them on a side: those within one
 * reference, then the joins between two, whose marks paint after theirs,
 * each the fewest reads first.
 */
export function inPaintOrder<
  J extends Pick<MergedJunction, 'count' | 'refName' | 'endRefName'>,
>(junctions: readonly J[]) {
  return [...junctions].sort(
    (a, b) => joinsLast(a) - joinsLast(b) || a.count - b.count,
  )
}

export interface JunctionsBandFeedInput {
  junctions: readonly MergedJunction[]
  /** By `junctionKey`: the junctions that hang in the strip below coverage, on the `down` mark. */
  downJunctionKeys: ReadonlySet<string>
  /** The view's displayed regions, which each foot resolves against. */
  displayed: readonly RegionInfo[]
  /** How many regions the view displays, where `displayed` leaves some out. */
  regionCount?: number
  colors: JunctionColors
}

/**
 * Every region's junctions feed, the fewest reads first, so the best
 * supported junction paints last. A junction draws from the displayed region
 * holding its start, or its end where only that reaches the other
 * (`drawsFromFar`), its end placed through the displayed region that holds
 * it, so one crosses a collapsed intron whole and a join between two
 * references runs from one's region to the other's. A junction with a foot on
 * no displayed region is left out (`junctionFootRegions`). A join between
 * references has no span for its height to plot (`junctionArcHeightFraction`),
 * so its mark draws its dome half as tall as its feet are apart on screen.
 */
export function buildJunctionsBandFeeds({
  junctions,
  downJunctionKeys,
  displayed,
  regionCount = displayed.length,
  colors,
}: JunctionsBandFeedInput): Map<number, JunctionsBandFeed> {
  const lanes = new Map<number, RegionLanes>()
  const regionHolding = junctions.length > 0 ? regionFinder(displayed) : none
  for (const j of inPaintOrder(junctions)) {
    const held = junctionFootRegions(j, regionHolding)
    if (held) {
      const turned = drawsFromFar(regionCount, held.own, held.far)
      const own = turned ? held.far : held.own
      let region = lanes.get(own)
      if (!region) {
        region = regionLanes()
        lanes.set(own, region)
      }
      // 'up' reserves no strip, so it is the safe side for a junction the
      // layout's merge never saw
      const side = region[laneOf(j, downJunctionKeys.has(j.key))]
      side.x.push(turned ? j.end : j.start)
      side.x2.push(turned ? j.start : j.end)
      side.x2Region.push(turned ? held.own : held.far)
      side.y.push(
        j.endRefName === j.refName
          ? junctionArcHeightFraction(Math.abs(j.end - j.start))
          : 0,
      )
      side.size.push(junctionStrokeWidth(j.count))
      side.color.push(
        withAbgrAlpha(
          junctionColor(j, colors),
          Math.round(255 * junctionOpacity(j.count)),
        ),
      )
      side.feet.push(turned ? linkFeet(j.feet[1], j.feet[0]) : junctionFeet(j))
      side.hits.push(j)
    }
  }
  return new Map([...lanes].map(([index, region]) => [index, feedOf(region)]))
}
