import { readIdAt, readNameAt } from '@jbrowse/alignments-core'
import {
  normalizedRgbToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { drawsFromFar } from '@jbrowse/render-core/marks'
import {
  CONNECTOR_ARROW,
  CONNECTOR_BOW,
  CONNECTOR_LEADING_2,
  CONNECTOR_MINUS_1,
  CONNECTOR_MINUS_2,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
  CONNECTOR_STRAIGHT,
} from '@jbrowse/render-core/shaders/connectorMarkConsts'
import { THROUGH_HIDDEN_LABEL } from '@jbrowse/sv-core'

import {
  arcSlotCategory,
  buildArcColorPalette,
} from '../../shaders/palettes.ts'
import { linkedReadColorSlot } from '../../shaders/slang/alignmentsUniforms.js.generated.ts'
import {
  LINKED_READ_LINE_ALPHA,
  LINKED_READ_LINE_WIDTH_PX,
} from '../../shaders/slang/linkedReadLine.consts.generated.ts'
import {
  arcColorCategoryLabel,
  arcSplitRelation,
} from '../../shared/legendUtils.ts'
import {
  LOOP_ARROW_MIN_FEATURE_HEIGHT_PX,
  LOOP_MAX_ARROW_PX,
  LOOP_STROKE_WIDTH_PX,
  connectorShape,
  loopDipPx,
  screenOrder,
} from './computeOverlay.ts'

import type { SwatchCategory } from '../../LinearAlignmentsDisplay/colorUtils.ts'
import type { ColorPalette, RGBColor } from '../../shaders/colors.ts'
import type { LinkedPair } from './compute.ts'
import type { DisplayedRegion } from './computeOverlay.ts'
import type { HiddenSegment } from '@jbrowse/alignments-core'
import type { ConnectorChannels } from '@jbrowse/render-core/marks'

/**
 * What a hover or click on connector `i` acts on and names: a junction
 * through regions not shown carries their segments, and a split class `relation`,
 * how the two ends relate, which its hover states.
 */
export interface ConnectorHit {
  id1: string
  id2: string
  readName: string
  label: string
  hiddenSegmentsBetween?: HiddenSegment[]
  relation?: string
  /** The channels' first end is `id2`'s (`turnedConnector`). */
  turned?: true
}

/** One region's connectors as the connector mark reads them, and their reads. */
export interface ConnectorFeed {
  channels: ConnectorChannels
  hits: ConnectorHit[]
}

class Lanes {
  x: number[] = []
  x2: number[] = []
  x2Region: number[] = []
  row: number[] = []
  row2: number[] = []
  bend: number[] = []
  width: number[] = []
  color: number[] = []
  bits: number[] = []
  hits: ConnectorHit[] = []

  feed(): ConnectorFeed {
    return {
      channels: {
        x: Uint32Array.from(this.x),
        x2: Uint32Array.from(this.x2),
        x2Region: Uint32Array.from(this.x2Region),
        row: Uint32Array.from(this.row),
        row2: Uint32Array.from(this.row2),
        bend: Float32Array.from(this.bend),
        width: Float32Array.from(this.width),
        color: Uint32Array.from(this.color),
        bits: Uint8Array.from(this.bits),
        count: this.x.length,
      },
      hits: this.hits,
    }
  }
}

/** How far a maps-back loop's arrowhead arms reach, 0 where a row is too thin for one. */
export function connectorArrowPx(featureHeight: number) {
  return featureHeight >= LOOP_ARROW_MIN_FEATURE_HEIGHT_PX
    ? Math.min(featureHeight, LOOP_MAX_ARROW_PX) / 2
    : 0
}

function within(r: DisplayedRegion, bp: number) {
  return bp >= (r.start ?? -Infinity) && bp <= (r.end ?? Infinity)
}

// Where an end places: through the region its read was fetched in where that
// holds the bp, else the first that does, since a long read fetched in one
// region can end, and so join, in the next. A region of another genome holds no
// bp of this one, whatever its refName. Where none does, the read overhangs its
// region's edge and the end stops there, as the read's own body does.
function placeEnd(
  displayedRegions: readonly DisplayedRegion[],
  fetchedIn: number,
  r: DisplayedRegion,
  bp: number,
) {
  const holding = within(r, bp)
    ? fetchedIn
    : displayedRegions.findIndex(
        o =>
          o.refName === r.refName &&
          o.assemblyName === r.assemblyName &&
          within(o, bp),
      )
  return holding === -1
    ? {
        region: fetchedIn,
        bp: Math.min(Math.max(bp, r.start ?? -Infinity), r.end ?? Infinity),
      }
    : { region: holding, bp }
}

/**
 * Where a pair's two ends place on the displayed regions (`connectorInstance`'s
 * `region`, `x`, `x2Region` and `x2`), undefined where an end's region is not
 * displayed.
 */
export function connectorEnds(
  {
    e1,
    e2,
    c,
  }: {
    e1: { displayedRegionIndex: number }
    e2: { displayedRegionIndex: number }
    c: { bp1: number; bp2: number }
  },
  displayedRegions: readonly DisplayedRegion[],
) {
  const r1 = displayedRegions[e1.displayedRegionIndex]
  const r2 = displayedRegions[e2.displayedRegionIndex]
  if (r1 && r2) {
    const own = placeEnd(displayedRegions, e1.displayedRegionIndex, r1, c.bp1)
    const far = placeEnd(displayedRegions, e2.displayedRegionIndex, r2, c.bp2)
    return { region: own.region, x: own.bp, x2Region: far.region, x2: far.bp }
  }
  return undefined
}

/**
 * One pair as the connector mark draws it: each end placed on the region
 * holding it (`x`, `x2` and `x2Region`, the first end's region `region`), the
 * rows, the `bend` (a loop's set depth, a discordant dip, or `CONNECTOR_BOW`),
 * the stroke `width`, the palette `slot` its class color comes from at
 * `alpha`, whether it joins two segments across one the view never fetched
 * (`throughHidden`, painted `colorThroughHidden` in place of the class color:
 * `connectorRgb`), and the `CONNECTOR_*` bits. Undefined where an end's
 * region is not displayed.
 */
export function connectorInstance(
  pair: LinkedPair,
  displayedRegions: readonly DisplayedRegion[],
  pileupHeight: number,
  rowPitch: number,
  arrows: boolean,
) {
  const { e1, e2, c } = pair
  const r1 = displayedRegions[e1.displayedRegionIndex]
  const r2 = displayedRegions[e2.displayedRegionIndex]
  const ends = connectorEnds(pair, displayedRegions)
  if (r1 && r2 && ends) {
    const { region, x, x2Region, x2 } = ends
    const { straight, loop, dipPx, elbow } = connectorShape(
      pair,
      r1,
      r2,
      displayedRegions,
      pileupHeight,
    )
    return {
      region,
      x,
      x2,
      x2Region,
      row: e1.data.readYs[e1.readIdx]!,
      row2: e2.data.readYs[e2.readIdx]!,
      bend: loop ? loopDipPx(rowPitch) : (dipPx ?? CONNECTOR_BOW),
      width: loop ? LOOP_STROKE_WIDTH_PX : LINKED_READ_LINE_WIDTH_PX,
      slot: linkedReadColorSlot(c.colorType),
      throughHidden: !!pair.hiddenSegmentsBetween?.length,
      alpha: loop ? 1 : LINKED_READ_LINE_ALPHA,
      straight,
      elbow,
      loop,
      bits:
        (c.s1 < 0 ? CONNECTOR_MINUS_1 : 0) |
        (c.s2 < 0 ? CONNECTOR_MINUS_2 : 0) |
        (c.isSplit ? CONNECTOR_LEADING_2 : 0) |
        (straight ? CONNECTOR_STRAIGHT : 0) |
        (elbow === 'runFirst' ? CONNECTOR_RUN_FIRST : 0) |
        (elbow === 'runLast' ? CONNECTOR_RUN_LAST : 0) |
        (loop && arrows ? CONNECTOR_ARROW : 0),
    }
  }
  return undefined
}

/**
 * A placed connector drawn from its other end, the same curve. A first end's
 * handle leaves along its read and a split's second end's against it
 * (`CONNECTOR_LEADING_2`), so a split's second end comes first with its strand
 * bit flipped. No loop turns, both its ends lying in one region, so its arrow is
 * not carried.
 */
export function turnedConnector<
  T extends Pick<
    NonNullable<ReturnType<typeof connectorInstance>>,
    'region' | 'x' | 'x2Region' | 'x2' | 'row' | 'row2' | 'bits'
  >,
>(placed: T): T {
  const { region, x, x2Region, x2, row, row2, bits } = placed
  const has = (bit: number) => (bits & bit) !== 0
  return {
    ...placed,
    region: x2Region,
    x: x2,
    x2Region: region,
    x2: x,
    row: row2,
    row2: row,
    bits:
      (has(CONNECTOR_MINUS_2) === has(CONNECTOR_LEADING_2)
        ? 0
        : CONNECTOR_MINUS_1) |
      (has(CONNECTOR_MINUS_1) ? CONNECTOR_MINUS_2 : 0) |
      (bits & CONNECTOR_STRAIGHT) |
      (has(CONNECTOR_RUN_FIRST) ? CONNECTOR_RUN_LAST : 0) |
      (has(CONNECTOR_RUN_LAST) ? CONNECTOR_RUN_FIRST : 0),
  }
}

/**
 * The color a placed connector paints: its class's from the arc palette
 * `slotRgb`, or `colorThroughHidden` where it passes through a segment the
 * view never fetched, since it is then no junction of the read.
 */
export function connectorRgb(
  { slot, throughHidden }: { slot: number; throughHidden: boolean },
  slotRgb: readonly RGBColor[],
  colors: Pick<ColorPalette, 'colorThroughHidden'>,
) {
  return throughHidden ? colors.colorThroughHidden : slotRgb[slot]!
}

/**
 * One pair the straight-line pass draws (`GroupConnectors.linePairs`), in
 * `connectorInstance`'s shape: that pass draws every pair it holds as a
 * straight line, so a pair whose own shape would dip under its row is
 * straight here too.
 */
export function linePassInstance(
  pair: LinkedPair,
  displayedRegions: readonly DisplayedRegion[],
  pileupHeight: number,
  rowPitch: number,
) {
  const placed = connectorInstance(
    pair,
    displayedRegions,
    pileupHeight,
    rowPitch,
    false,
  )
  return placed && !placed.straight
    ? {
        ...placed,
        bend: CONNECTOR_BOW,
        width: LINKED_READ_LINE_WIDTH_PX,
        alpha: LINKED_READ_LINE_ALPHA,
        straight: true,
        bits: placed.bits | CONNECTOR_STRAIGHT,
      }
    : placed
}

/**
 * Whether a placed connector reaches into one of `windows`, the bp each
 * displayed region shows, each by its `regionIndex` (else its place in the
 * list): its two ends, in screen order
 * across the regions, span part of a window. One joining two regions crosses
 * the screen between them, so an end stopped at its own region's edge still
 * reaches into the window holding the other.
 */
export function connectorInWindows(
  {
    region,
    x,
    x2Region,
    x2,
  }: { region: number; x: number; x2Region: number; x2: number },
  displayedRegions: readonly DisplayedRegion[],
  windows: readonly { start: number; end: number; regionIndex?: number }[],
) {
  const a = screenOrder(displayedRegions, region, x)
  const b = screenOrder(displayedRegions, x2Region, x2)
  return windows.some((w, i) => {
    const p = screenOrder(displayedRegions, w.regionIndex ?? i, w.start)
    const q = screenOrder(displayedRegions, w.regionIndex ?? i, w.end)
    return Math.max(a, b) > Math.min(p, q) && Math.min(a, b) < Math.max(p, q)
  })
}

// Clearance under the deepest apex for the stroke, which a hover thickens.
const DIP_FLOOR_PAD_PX = 2
// The share of the room under its row a dip may take. Short of all of it, so
// the rows the floor flattens keep their apexes apart, in row order, where
// taking it all piled every one of them on the floor as a stripe.
const DIP_ROOM_SHARE = 0.5

/** The deepest a dip starting at `rowCenterPx` reaches above `dipFloorPx`. */
function dipRoomPx(rowCenterPx: number, dipFloorPx: number) {
  return Math.max(
    0,
    (dipFloorPx - DIP_FLOOR_PAD_PX - rowCenterPx) * DIP_ROOM_SHARE,
  )
}

/**
 * A placed connector's `bend` as the connector mark draws it: a dip or loop
 * takes at most half the room between its lower row's center and
 * `dipFloorPx`, measured from its section's pileup top. A bow keeps its
 * sentinel. The connector feed and the alignments tables both read it here.
 */
export function flooredBend(
  { bend, row, row2 }: { bend: number; row: number; row2: number },
  featureHeight: number,
  rowPitch: number,
  dipFloorPx: number,
) {
  return bend === CONNECTOR_BOW
    ? bend
    : Math.min(
        bend,
        dipRoomPx(
          Math.max(row, row2) * rowPitch + featureHeight / 2,
          dipFloorPx,
        ),
      )
}

export interface ConnectorFeedInput {
  pairs: readonly LinkedPair[]
  displayedRegions: readonly DisplayedRegion[]
  featureHeight: number
  featureSpacing: number
  /** The section's laid-out pileup band, which a discordant dip is sized to. */
  pileupHeight: number
  /**
   * How far below the band's top the bottom of the display sits. A dip or
   * loop takes at most half the room between its row and there.
   */
  dipFloorPx: number
  colors: ColorPalette
  labels?: Partial<Record<SwatchCategory, string>>
}

/**
 * One section's connectors by the displayed region holding each pair's first
 * end, the far end placed through the region holding it. Everything here is
 * layout, never a screen position, so a pan or zoom rebuilds nothing: the
 * mark projects both ends through the view's region table.
 *
 * A normal connection is a straight segment, a maps-back loop dips a set depth
 * under its row and ends in an arrowhead, and everything else dips by
 * `discordantDipPx` (`connectorShape`), or by half the room left above
 * `dipFloorPx` where that is less.
 */
export function buildConnectorFeeds({
  pairs,
  displayedRegions,
  featureHeight,
  featureSpacing,
  pileupHeight,
  dipFloorPx,
  colors,
  labels,
}: ConnectorFeedInput): Map<number, ConnectorFeed> {
  const palette = buildArcColorPalette(colors)
  const rowPitch = featureHeight + featureSpacing
  const arrows = connectorArrowPx(featureHeight) > 0
  const byRegion = new Map<number, Lanes>()
  for (const pair of pairs) {
    const placed = connectorInstance(
      pair,
      displayedRegions,
      pileupHeight,
      rowPitch,
      arrows,
    )
    if (placed) {
      const turns = drawsFromFar(
        displayedRegions.length,
        placed.region,
        placed.x2Region,
      )
      const drawn = turns ? turnedConnector(placed) : placed
      let lanes = byRegion.get(drawn.region)
      if (!lanes) {
        lanes = new Lanes()
        byRegion.set(drawn.region, lanes)
      }
      const opaque = normalizedRgbToABGR(
        ...connectorRgb(placed, palette, colors),
      )
      lanes.x.push(drawn.x)
      lanes.x2.push(drawn.x2)
      lanes.x2Region.push(drawn.x2Region)
      lanes.row.push(drawn.row)
      lanes.row2.push(drawn.row2)
      lanes.bend.push(flooredBend(placed, featureHeight, rowPitch, dipFloorPx))
      lanes.width.push(placed.width)
      lanes.color.push(
        placed.alpha === 1
          ? opaque
          : withAbgrAlpha(opaque, Math.round(placed.alpha * 255)),
      )
      lanes.bits.push(drawn.bits)
      lanes.hits.push({
        id1: readIdAt(pair.e1.data, pair.e1.readIdx)!,
        id2: readIdAt(pair.e2.data, pair.e2.readIdx)!,
        readName: readNameAt(pair.e1.data, pair.e1.readIdx),
        label: placed.throughHidden
          ? THROUGH_HIDDEN_LABEL
          : arcColorCategoryLabel(arcSlotCategory(placed.slot), labels),
        hiddenSegmentsBetween: pair.hiddenSegmentsBetween,
        relation: arcSplitRelation(arcSlotCategory(placed.slot)),
        ...(turns ? { turned: true as const } : {}),
      })
    }
  }
  return new Map([...byRegion].map(([region, lanes]) => [region, lanes.feed()]))
}
