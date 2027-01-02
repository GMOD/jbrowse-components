import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_N,
  CIGAR_RUN,
  CIGAR_X,
  MIN_INDEL_PX,
  visitCigarRenderedSegments,
} from '@jbrowse/cigar-utils'
import {
  SimpleFeature,
  assembleLocStringRaw,
  doesIntersect2,
  getBpRangeDisplayStr,
} from '@jbrowse/core/util'
import { upperBound } from '@jbrowse/core/util/binarySearch'
import { cssColorToABGR, withAbgrAlpha } from '@jbrowse/core/util/colorBits'
import { RECT_FLAG_INSET, getFeatureName } from '@jbrowse/plugin-features'
import { MIN_RECT_WIDTH_PX } from '@jbrowse/render-core/shaders/rowRectConsts'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  CIGAR_OP_N,
  NO_CIGAR_OPS,
  attributeTooltipLines,
  colorSchemes,
  isAttributeLabels,
  parseAttributeValue,
  readChannelValue,
  syntenyBlockLines,
} from '@jbrowse/synteny-core'

import {
  KIND_BASE,
  KIND_CIGAR_D,
  KIND_CIGAR_I,
  KIND_CIGAR_N,
  KIND_CIGAR_X,
  KIND_MARKER,
} from '../LinearSyntenyRPC/syntenyKinds.ts'
import { statedBlock } from '../statedBlock.ts'
import { getMate, isArrayRecord, isNamedRecord } from '../syntenyMate.ts'
import { NO_GAPS_BESIDE, lanePairKey } from './alignmentOps.ts'
import { isCopyLane, laneGenome, laneOf } from './copyLane.ts'
import {
  annotatedSpans,
  geneGlyphGeometry,
  genePxDir,
  isGeneRow,
} from './geneGlyph.ts'
import { assemblyGapTest } from './laneGaps.ts'
import { readSpansOf, withinRead } from './laneRead.ts'
import { STRAND_GAP_PX, laneReachPx } from './laneStack.ts'
import {
  frameOpenings,
  frameTickXs,
  groupSpansLanes,
  rowFramesOf,
} from './layoutMultiWay.ts'
import { PX_ORIGIN } from './multiwayRenderTypes.ts'
import { isWithoutRibbonRecord } from './repeatNotice.ts'
import { ribbonPaintOf } from './ribbonPaint.ts'

import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type {
  AlignmentOpsById,
  GapsBesideById,
  IndelChange,
  LaneLinks,
} from './alignmentOps.ts'
import type { GeneColors } from './geneColor.ts'
import type { LaneGene } from './geneGlyph.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type { NamedSpan } from './laneLabels.ts'
import type { Lane, LaneBand, LaneStack } from './laneStack.ts'
import type {
  LaneSegment,
  MultiWayPlacement,
  PlacedGroup,
  Span,
} from './layoutMultiWay.ts'
import type {
  GlyphHit,
  GlyphLayer,
  LaneEnd,
  LaneGlyphData,
  MultiWayCell,
  RibbonLayer,
  RibbonRef,
  RibbonTarget,
} from './multiwayRenderTypes.ts'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  AttributeRange,
  CigarOpMask,
  IndelsDrawing,
  SyntenyColorPaint,
  SyntenyOpacitySnapshot,
} from '@jbrowse/synteny-core'

const BOX_ALPHA = 64
// a bridge crosses the skipped lane's genes, so it draws under adjacent ribbons
const BRIDGE_ALPHA = 0.4
// a source's block, under the ribbons of the pairs it chains
const UNDERLAY_ALPHA = 0.5

function underlayKey(row: number) {
  return `underlay:${row}`
}

export function ribbonsKey(row: number, toRow = row + 1) {
  return toRow === row + 1 ? `ribbons:${row}` : `ribbons:${row}>${toRow}`
}
export function indelsKey(row: number) {
  return `indels:${row}`
}
export function ticksKey(row: number) {
  return `ticks:${row}`
}
export function glyphsKey(row: number) {
  return `glyphs:${row}`
}
export function boxesKey(row: number) {
  return `boxes:${row}`
}
export const BANDS_KEY = 'bands'
export function outlineKey(key: string) {
  return `${key}:outline`
}

export function locOn(lane: Lane, refName: string, start: number, end: number) {
  return `${lane.assemblyName} ${lane.canon(refName)}:${getBpRangeDisplayStr(Math.round(start), Math.round(end))}`
}

function lines(...parts: (string | undefined)[]) {
  return parts.filter(Boolean).join('\n')
}

/** the frame `lane` draws a contig in, of the several it can hold */
export function contigFrameOf(lane: Lane, refName: string) {
  const name = lane.canon(refName)
  return rowFramesOf(lane.frame).find(f => lane.canon(f.refName) === name)
}

function holesOn(lane: Lane, refName: string) {
  const frame = contigFrameOf(lane, refName)
  return frame ? frameOpenings(frame).map(o => o.at) : []
}

/**
 * A ribbon piece: `start1` to `end1` on `lane1`, ascending, aligned linearly
 * to the stretch running `from2` to `to2` on `lane2`, `to2` below `from2` on
 * the reverse strand
 */
interface AlignedPiece {
  lane1: Lane
  refName1: string
  start1: number
  end1: number
  lane2: Lane
  refName2: string
  from2: number
  to2: number
  /** the one displayed piece of `lane1` it draws on */
  segment1?: LaneSegment
  /**
   * set where `from2` and `to2` are one bp, the lane's side of an indel, which
   * draws as wide as the hole open there: the way the piece crosses that hole
   */
  crossing2?: 1 | -1
}

/** how a ribbon instance draws, and what a hover on it names */
interface RibbonInk {
  kind: number
  target: number
  color: number
  /** the runs it joins; undefined for a lane pair's own link and a block */
  pair?: RibbonPair
}

/**
 * The runs of a group's placements a ribbon joins, indexing each lane's
 * `placements`, and the record that states them
 */
export interface RibbonPair {
  record: Feature
  upperRun: number
  lowerRun: number
}

/**
 * `piece` cut on both rows together to the part each row's `rows.spans`
 * stretch holds, so its edges still join the bases it aligns. Undefined where
 * nothing is left; the piece as given where neither row has a span on its
 * contig.
 */
function cutToRowSpans(piece: AlignedPiece): AlignedPiece | undefined {
  const { lane1, refName1, start1, end1, lane2, refName2, from2, to2 } = piece
  let t0 = 0
  let t1 = 1
  // narrows [t0, t1] to the share of a -> b inside the lane's span
  const within = (
    { span, canon }: Lane,
    refName: string,
    a: number,
    b: number,
  ) => {
    if (!span || canon(refName) !== span.refName) {
      return true
    }
    // a point on the base two adjoining spans share is the second's
    if (a === b) {
      return a >= span.start && a < span.end
    }
    const ta = (span.start - a) / (b - a)
    const tb = (span.end - a) / (b - a)
    t0 = Math.max(t0, Math.min(ta, tb))
    t1 = Math.min(t1, Math.max(ta, tb))
    return true
  }
  if (
    !within(lane1, refName1, start1, end1) ||
    !within(lane2, refName2, from2, to2) ||
    t1 <= t0
  ) {
    return undefined
  }
  return t0 === 0 && t1 === 1
    ? piece
    : {
        ...piece,
        start1: start1 + t0 * (end1 - start1),
        end1: start1 + t1 * (end1 - start1),
        from2: from2 + t0 * (to2 - from2),
        to2: from2 + t1 * (to2 - from2),
      }
}

/**
 * A source's block, its `lane1` the anchor, as each displayed region draws it.
 * An end the region cuts off stops both rows at the outermost of the block's
 * `pairs` in the region, a pair crossing its end cut in proportion, since genes
 * are spaced differently in two genomes and the base across from the region's
 * own end is not known.
 */
function cutToRegions(
  block: AlignedPiece,
  pairs: readonly Feature[],
): AlignedPiece[] {
  const { lane1, refName1, start1, end1, from2, to2 } = block
  return lane1.segmentsOf(refName1, start1, end1).flatMap(segment1 => {
    const { start, end } = segment1
    const held = pairs.filter(p =>
      doesIntersect2(p.get('start'), p.get('end'), start, end),
    )
    if (held.length === 0) {
      return []
    }
    const mates = held.flatMap(p => {
      const mate = getMate(p)!
      const [from, to] = [p.get('start'), p.get('end')]
      const perBp = (mate.end - mate.start) / (to - from || 1)
      return [Math.max(start, from), Math.min(end, to)].map(bp =>
        p.get('strand') === -1
          ? mate.end - (bp - from) * perBp
          : mate.start + (bp - from) * perBp,
      )
    })
    const lo = Math.min(...mates)
    const hi = Math.max(...mates)
    const [first, last] = from2 <= to2 ? [lo, hi] : [hi, lo]
    const startsHere = start === start1
    const endsHere = end === end1
    return [
      {
        ...block,
        segment1,
        start1: startsHere
          ? start
          : Math.max(start, Math.min(...held.map(p => p.get('start')))),
        end1: endsHere
          ? end
          : Math.min(end, Math.max(...held.map(p => p.get('end')))),
        from2: startsHere ? from2 : first,
        to2: endsHere ? to2 : last,
      },
    ]
  })
}

/** px of a stretch of `segment`, which one scale draws */
function pxWithin({ start, end, px }: LaneSegment, from: number, to: number) {
  const perBp = (px[1] - px[0]) / (end - start || 1)
  return [px[0] + (from - start) * perBp, px[0] + (to - start) * perBp] as const
}

/**
 * Adds `piece`'s ribbon, cut wherever either lane opens a hole inside its
 * stretch, so the hole stays open. The cut lands on the other lane in
 * proportion. Proportion misses the true position by up to the stretches'
 * length difference, so two holes that close in it are one breakpoint, each
 * kept at its own lane's `at`, and the breakpoints run in one order on both
 * lanes, as the piece does. `lane1Below` draws `lane1`'s side at the
 * gutter's foot, as the anchor's record does under a copy lane stacked above
 * it.
 */
function addAcrossHoles(
  builder: RibbonBuilder,
  piece: AlignedPiece,
  ink: RibbonInk,
  lane1Below = false,
) {
  const cut = cutToRowSpans(piece)
  if (!cut) {
    return
  }
  const { lane1, refName1, start1, end1, lane2, refName2, from2, to2 } = cut
  const length1 = end1 - start1
  const toLane2 = (bp1: number) =>
    from2 + ((bp1 - start1) / length1) * (to2 - from2)
  const toLane1 = (bp2: number) =>
    start1 + ((bp2 - from2) / (to2 - from2)) * length1
  const lo2 = Math.min(from2, to2)
  const hi2 = Math.max(from2, to2)
  const slack = Math.abs(hi2 - lo2 - length1) + 1
  const cuts = holesOn(lane1, refName1)
    .filter(at => at > start1 && at < end1)
    .map(at => ({ bp1: at, bp2: toLane2(at), paired: false }))
  for (const at of holesOn(lane2, refName2)) {
    if (at > lo2 && at < hi2) {
      const bp1 = toLane1(at)
      const same = cuts
        .filter(c => !c.paired && Math.abs(c.bp1 - bp1) < slack)
        .sort((a, b) => Math.abs(a.bp1 - bp1) - Math.abs(b.bp1 - bp1))[0]
      if (same) {
        same.bp2 = at
        same.paired = true
      } else {
        cuts.push({ bp1, bp2: at, paired: true })
      }
    }
  }
  const at1 = cuts.map(c => c.bp1).sort((a, b) => a - b)
  const at2 = cuts.map(c => c.bp2).sort((a, b) => (a - b) * (to2 - from2))
  const bounds = [
    { bp1: start1, bp2: from2 },
    ...at1.map((bp1, i) => ({ bp1, bp2: at2[i]! })),
    { bp1: end1, bp2: to2 },
  ]
  const point = cut.crossing2 && lane2.pointOf(refName2, from2)
  // a row's span cuts the stretch and not the hole, so the part of the hole
  // under what is left is its share of the whole stretch
  const acrossPoint = (bp1: number) => {
    const [before, after] = point!
    const t = (bp1 - piece.start1) / (piece.end1 - piece.start1)
    return before + (cut.crossing2 === 1 ? t : 1 - t) * (after - before)
  }
  for (let i = 1; i < bounds.length; i++) {
    const a = bounds[i - 1]!
    const b = bounds[i]!
    const s1 = piece.segment1
      ? pxWithin(piece.segment1, a.bp1, b.bp1)
      : lane1.spanOf(refName1, a.bp1, b.bp1)
    const s2 = !cut.crossing2
      ? lane2.spanOf(refName2, a.bp2, b.bp2)
      : point
        ? ([acrossPoint(a.bp1), acrossPoint(b.bp1)] as const)
        : // straight down to a lane with no frame; where it has one, the point
          // is out of reach
          lane2.frame
          ? undefined
          : s1
    if (s1 && s2) {
      if (lane1Below) {
        builder.add(s2, s1, ink)
      } else {
        builder.add(s1, s2, ink)
      }
    }
  }
}

const ANCHOR_RULE_TICK_PX = 4

/** Where the anchor's rule sits in the gutter under `upper`: flush under that lane */
export function anchorRuleY(upper: Lane, bandHeight: number) {
  return upper.bandTop + bandHeight
}

/** Where the rule sits in the gutter over `lower`, above the anchor: flush over that lane */
export function anchorRuleAboveY(lower: Lane) {
  return lower.bandTop
}

export function anchorRowIn(lanes: readonly Lane[]) {
  return Math.max(
    lanes.findIndex(lane => lane.isAnchor),
    0,
  )
}

/**
 * Two placements of one group a source row states as a pair. A table folding
 * its rows by anchor gene puts both halves of a split gene in one group, and
 * only the rows say which half of one lane is which half of the next.
 */
function statedTogether(
  a: MultiWayPlacement | undefined,
  b: MultiWayPlacement | undefined,
) {
  const other = b?.rows
  return (
    a?.rows === undefined ||
    other === undefined ||
    a.rows.some(row => other.includes(row))
  )
}

export function* lanePairs(lanes: Lane[], glyphHeight: number) {
  for (let row = 0; row + 1 < lanes.length; row++) {
    const upper = lanes[row]!
    const lower = lanes[row + 1]!
    yield {
      row,
      upper,
      lower,
      y1: upper.glyphTop + glyphHeight,
      y2: lower.layerTop,
    }
  }
}

function ascending([a, b]: Span): Span {
  return a <= b ? [a, b] : [b, a]
}

/**
 * `bp1`→`bp4` is one edge and `bp2`→`bp3` the other, so a reversed span draws
 * the crossed parallelogram of an inversion.
 */
class RibbonBuilder {
  bp1: number[] = []
  bp2: number[] = []
  bp3: number[] = []
  bp4: number[] = []
  kinds: number[] = []
  featureIdx: number[] = []
  colors: number[] = []
  pairs: (RibbonPair | undefined)[] = []

  get count() {
    return this.bp1.length
  }

  add(s1: Span, s2: Span, { kind, target, color, pair }: RibbonInk) {
    this.bp1.push(s1[0])
    this.bp2.push(s1[1])
    this.bp4.push(s2[0])
    this.bp3.push(s2[1])
    this.kinds.push(kind)
    this.featureIdx.push(target)
    this.colors.push(color)
    this.pairs.push(pair)
  }

  build(): MultiWayCell {
    const data: SyntenyInstanceData = {
      bp1: Float32Array.from(this.bp1),
      bp2: Float32Array.from(this.bp2),
      bp3: Float32Array.from(this.bp3),
      bp4: Float32Array.from(this.bp4),
      base0: 0,
      base1: 0,
      kinds: Uint8Array.from(this.kinds),
      instanceFeatureIdx: Uint32Array.from(this.featureIdx),
      instanceCount: this.bp1.length,
      colors: Uint32Array.from(this.colors),
    }
    return { kind: 'ribbons', data }
  }
}

/** -1 where the lane draws the stretch right to left */
function turnOf(
  lane: Lane,
  { refName, start, end }: { refName: string; start: number; end: number },
) {
  return lane.turned(refName, start, end) ? -1 : 1
}

/**
 * A hovered ribbon's tooltip in the lines the synteny views print a block in:
 * the two lanes it joins, `Inverted` where it is drawn crossed, as the strand
 * color and its key say, then the channels its record carries.
 * A ribbon whose lanes do not each name one placement keeps `label`. An
 * array record's ribbon is never inverted and says it pairs no copies.
 */
export function ribbonTooltip(
  label: string,
  sides: readonly RibbonSide[],
  record: Feature,
  attributeRanges: Record<string, AttributeRange>,
) {
  const attributes: Record<string, number | string> = {}
  for (const [name, range] of Object.entries(attributeRanges)) {
    const value = isAttributeLabels(range)
      ? parseAttributeValue(record.get(name))
      : readChannelValue(record, name)
    if (
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value))
    ) {
      attributes[name] = value
    }
  }
  return (
    sides.length === 2
      ? syntenyBlockLines({
          sides: sides.map(({ lane, placement }) => ({
            assemblyName: lane.label,
            name: placement.name,
            refName: lane.canon(placement.refName),
            start: Math.round(placement.start),
            end: Math.round(placement.end),
          })),
          inverted:
            !isArrayRecord(record) &&
            sides.reduce(
              (strand, { lane, placement, orientation }) =>
                strand * orientation * turnOf(lane, placement),
              1,
            ) < 0,
          attributes,
        })
      : [label, ...attributeTooltipLines(attributes)]
  )
    .concat(isArrayRecord(record) ? ['Repeat, copies not paired'] : [])
    .join('\n')
}

interface IndelEnd {
  assemblyName: string
  refName: string
  start: number
  end: number
}

/**
 * A shape a gutter paints, in whole bases and not cut to the screen: an op of
 * an alignment, or, between two runs the worker cut it into, all that it skips
 * there as one `D` (`N` where every op is) and all that it adds as one `I`.
 * One side is a point, `start` and `end` alike: the lane's for `D` and `N`, the
 * anchor's for `I`.
 */
export interface PaintedIndel {
  op: 'I' | 'D' | 'N'
  /** the lane read against the anchor, a copy lane by its own name */
  lane: string
  /** the lane's side, on its genome */
  mate: IndelEnd
  /** the side it is read against: the anchor's, or the lane above's in a lane pair */
  anchor: IndelEnd
}

export interface RibbonGeometry {
  cells: Map<string, MultiWayCell>
  layers: RibbonLayer[]
  /** indexed by a ribbon's `instanceFeatureIdx` */
  targets: RibbonTarget[]
  groupTarget: Map<string, number>
  linkTarget: Map<string, number>
  /**
   * by gutter key and instance, the runs a group's ribbon joins and the
   * record a click opens over the target's
   */
  pairs: Map<string, readonly (RibbonPair | undefined)[]>
  /** each insertion and deletion painted */
  indels: PaintedIndel[]
}

const INDEL_BITS = new Map<number, CigarOpMask>([
  [KIND_CIGAR_I, CIGAR_OP_I],
  [KIND_CIGAR_D, CIGAR_OP_D],
  [KIND_CIGAR_N, CIGAR_OP_N],
])

/**
 * What the ribbons meeting the screen, `width` px from the stack's origin,
 * paint: each color, its alpha left out, whether one draws a stretch differing
 * from its mate over equal length, and the indel ops painted
 */
export function ribbonInkOnScreen(
  cells: RibbonGeometry['cells'],
  width: number,
) {
  const colors = new Set<number>()
  let mismatches = false
  let indels: CigarOpMask = NO_CIGAR_OPS
  for (const cell of cells.values()) {
    if (cell.kind === 'ribbons') {
      const { bp1, bp2, bp3, bp4, kinds, colors: fills } = cell.data
      for (let i = 0; i < cell.data.instanceCount; i++) {
        if (
          Math.max(bp1[i]!, bp2[i]!, bp3[i]!, bp4[i]!) >= 0 &&
          Math.min(bp1[i]!, bp2[i]!, bp3[i]!, bp4[i]!) <= width
        ) {
          if (kinds[i] === KIND_CIGAR_X) {
            mismatches = true
          } else if (INDEL_BITS.has(kinds[i]!)) {
            indels |= INDEL_BITS.get(kinds[i]!)!
          } else {
            colors.add(fills[i]! & 0xffffff)
          }
        }
      }
    }
  }
  return { colors, mismatches, indels }
}

/** the 1-based feature id the passes compare for `ref`, or 0 for none */
export function ribbonFeatureId(
  { groupTarget, linkTarget }: RibbonGeometry,
  ref: RibbonRef | undefined,
) {
  const idx =
    ref?.groupKey !== undefined
      ? groupTarget.get(ref.groupKey)
      : ref?.linkId !== undefined
        ? linkTarget.get(ref.linkId)
        : undefined
  return idx === undefined ? 0 : idx + 1
}

/**
 * The collinear blocks the pairs' source chains them into (`statedBlock`): one
 * record per block, spanning the block on the pairs' side with its mate on the
 * other, and each pair's way to it. A block is painted,
 * hovered and clicked as this record, so it reads the block's own fields and
 * none of one pair's.
 */
function sourceBlocksOf(records: Iterable<Feature>) {
  const byKey = new Map<string, Feature>()
  const ofPair = new Map<Feature, Feature>()
  for (const record of records) {
    const stated = statedBlock(record)
    const mate = getMate(record)
    if (stated && mate) {
      const { name, start, end, mateStart, mateEnd, strand } = stated
      const refName = record.get('refName')
      const key = `block:${mate.assemblyName}:${mate.refName}:${refName}:${name}`
      let block = byKey.get(key)
      if (!block) {
        block = new SimpleFeature({
          uniqueId: key,
          assemblyName: record.get('assemblyName'),
          refName,
          start,
          end,
          strand,
          block: name,
          blockSpan: record.get('blockSpan'),
          mate: {
            assemblyName: mate.assemblyName,
            refName: mate.refName,
            start: mateStart,
            end: mateEnd,
          },
        })
        byKey.set(key, block)
      }
      ofPair.set(record, block)
    }
  }
  return ofPair
}

interface LinkMate {
  refName: string
  start: number
  end: number
  assemblyName?: string
}

export function mismatchCss(field: string | undefined) {
  const { cigarColors } =
    field === 'strand' ? colorSchemes.strand : colorSchemes.default
  return cigarColors.X
}

export function mismatchColor(field: string | undefined) {
  return cssColorToABGR(mismatchCss(field))
}

const INDEL_INKS = {
  [CIGAR_I]: { op: 'I', kind: KIND_CIGAR_I },
  [CIGAR_D]: { op: 'D', kind: KIND_CIGAR_D },
  [CIGAR_N]: { op: 'N', kind: KIND_CIGAR_N },
} as const

type IndelOp = keyof typeof INDEL_INKS

/** What one gutter paints indels into, and what it may not paint across */
interface IndelPainter {
  builder: RibbonBuilder
  painted: PaintedIndel[]
  /** holds the records */
  lane1: Lane
  /** holds their mates */
  lane2: Lane
  lane1Below: boolean
  /** whether a stretch of `lane1` or `lane2` meets a gap in its assembly */
  meetsGap1: ReturnType<ReturnType<typeof assemblyGapTest>>
  meetsGap2: ReturnType<ReturnType<typeof assemblyGapTest>>
  /** whether a stretch of the anchor is near a gap in a graph lane's assembly */
  nearsGap: ReturnType<ReturnType<typeof assemblyGapTest>>
  /** whether the lane pairs any of the anchor a record of it skips */
  pairsElsewhere: (record: Feature, start: number, end: number) => boolean
  /** whether the records are a graph's (`differenceOf`) */
  graphNodes: boolean
}

const NOWHERE = () => false

/**
 * The stretches of its own lane a record pairs, in order: where each starts and
 * where it ends. All of a record that states no alignment
 */
function pairedStretches(record: Feature, ops: Uint32Array | undefined) {
  let bp: number = record.get('start')
  if (!ops) {
    return { starts: [bp], ends: [record.get('end')] }
  }
  const starts: number[] = []
  const ends: number[] = []
  for (let k = 0; k < ops.length; k++) {
    const packed = ops[k]!
    const op = packed & 0xf
    const isRun = op === CIGAR_RUN
    // a coarse run's second word is its length on the lane
    k += isRun ? 1 : 0
    if (isRun || OWN_OPS.has(op)) {
      const from = bp
      bp += packed >>> 4
      if (bp > from && (isRun || MATE_OPS.has(op))) {
        starts.push(from)
        ends.push(bp)
      }
    }
  }
  return { starts, ends }
}

/**
 * Whether one of `records` other than the one given pairs a base of the anchor
 * between `start` and `end`. Each record's alignment is read once, whatever
 * number of skips asks
 */
function pairedByAnother(records: readonly Feature[], ops?: AlignmentOpsById) {
  const others = records.map(record => ({
    record,
    refName: record.get('refName'),
    start: record.get('start'),
    end: record.get('end'),
    stretches: undefined as ReturnType<typeof pairedStretches> | undefined,
  }))
  return (record: Feature, start: number, end: number) => {
    const refName = record.get('refName')
    return others.some(other => {
      if (
        other.start >= end ||
        other.end <= start ||
        other.refName !== refName ||
        other.record === record
      ) {
        return false
      }
      other.stretches ??= pairedStretches(
        other.record,
        ops?.get(other.record.id()),
      )
      const { starts, ends } = other.stretches
      const next = upperBound(ends, start)
      return next < ends.length && starts[next]! < end
    })
  }
}

/**
 * One indel of `record`: `own` against `mate`, each in the record's order and
 * one of them a point. It joins the stretch the one lane has to that point on
 * the other, at `ink`'s opacity.
 */
function addIndel(
  painter: IndelPainter,
  op: IndelOp,
  record: Feature,
  own: Span,
  mate: Span,
  ink: RibbonInk,
) {
  const { builder, painted, lane1, lane2, lane1Below } = painter
  const refName1: string = record.get('refName')
  const refName2 = getMate(record)!.refName
  const crossing2 = record.get('strand') === -1 ? -1 : 1
  const name = INDEL_INKS[op].op
  const before = builder.count
  const [start, end] = ascending(mate)
  addAcrossHoles(
    builder,
    op === CIGAR_I
      ? {
          lane1: lane2,
          refName1: refName2,
          start1: start,
          end1: end,
          lane2: lane1,
          refName2: refName1,
          from2: own[0],
          to2: own[0],
          crossing2,
        }
      : {
          lane1,
          refName1,
          start1: own[0],
          end1: own[1],
          lane2,
          refName2,
          from2: start,
          to2: start,
          crossing2,
        },
    {
      ...ink,
      kind: INDEL_INKS[op].kind,
      color: withAbgrAlpha(
        cssColorToABGR(colorSchemes.strand.cigarColors[name]),
        ink.color >>> 24,
      ),
    },
    op === CIGAR_I ? !lane1Below : lane1Below,
  )
  if (builder.count > before) {
    painted.push({
      op: name,
      lane: lane2.assemblyName,
      mate: {
        assemblyName: laneGenome(lane2.assemblyName),
        refName: refName2,
        start,
        end,
      },
      anchor: {
        assemblyName: laneGenome(lane1.assemblyName),
        refName: refName1,
        start: own[0],
        end: own[1],
      },
    })
  }
}

const MATCHES = [CIGAR_M, CIGAR_EQ, CIGAR_X]
const OWN_OPS = new Set<number>([...MATCHES, CIGAR_D, CIGAR_N])
const MATE_OPS = new Set<number>([...MATCHES, CIGAR_I])

/**
 * The indels of `record`, whose alignment is `ops`, those with no matched base
 * between them together, each with where it starts on the two lanes
 */
function* indelChanges(record: Feature, ops: Uint32Array = new Uint32Array()) {
  const mate = getMate(record)!
  const dir2 = record.get('strand') === -1 ? -1 : 1
  let bp1: number = record.get('start')
  let bp2 = dir2 === -1 ? mate.end : mate.start
  let change: (IndelChange & { ops: number[] }) | undefined
  for (let k = 0; k < ops.length; k++) {
    const packed = ops[k]!
    const len = packed >>> 4
    const op = packed & 0xf
    if (op === CIGAR_I || op === CIGAR_D || op === CIGAR_N) {
      change ??= { ops: [], own: bp1, mate: bp2 }
      change.ops.push(packed)
    } else if (change) {
      yield change
      change = undefined
    }
    if (op === CIGAR_RUN) {
      bp1 += len
      bp2 += (ops[++k]! >>> 4) * dir2
    } else {
      bp1 += OWN_OPS.has(op) ? len : 0
      bp2 += MATE_OPS.has(op) ? len * dir2 : 0
    }
  }
  if (change) {
    yield change
  }
}

/**
 * All that is skipped as one op and all that is added as one, the skipped at
 * the low end of the lane's bases there. In one change the order is no fact, and
 * the low end is where `laneGapsOf` opens the lane's hole between two runs.
 */
function sumsOf({ ops }: IndelChange, dir2: number) {
  const skipped = ops.filter(packed => (packed & 0xf) !== CIGAR_I)
  const op = skipped.every(p => (p & 0xf) === CIGAR_N) ? CIGAR_N : CIGAR_D
  const total = (words: readonly number[]) =>
    words.reduce((bp, packed) => bp + (packed >>> 4), 0)
  const added = total(ops) - total(skipped)
  const sums = [(total(skipped) << 4) | op, (added << 4) | CIGAR_I]
  return dir2 === -1 ? sums.toReversed() : sums
}

/**
 * What a graph's lane is sure to skip or to add in one change: the difference.
 * The graph has the lane's bases there on nodes of their own and does not say
 * whether they are other sequence. Of hg38's 16,409 bases at SIGLEC14 that
 * HG00097.1 passes by, the 16,412 it has in their place are 99.8% alike. So as
 * many bases as both have step over both lanes, and nothing is painted on them.
 */
function differenceOf(change: IndelChange, dir2: number) {
  const [skip, add] = sumsOf(change, 1) as [number, number]
  const both = Math.min(skip >>> 4, add >>> 4)
  const words = [skip - (both << 4), (both << 4) | CIGAR_M, add - (both << 4)]
  return dir2 === -1 ? words.toReversed() : words
}

/**
 * The indels of `record` that share a point, with no matched base between
 * them: packed `ops` in the record's order, from `own` on its lane and `mate`
 * on the other. They are one change, so where either lane's stretch of it
 * meets a gap in that lane's assembly none is painted, nor where the lane has
 * the anchor's stretch elsewhere, and else each a pixel wide is.
 */
function addIndelChange(
  painter: IndelPainter,
  record: Feature,
  change: IndelChange,
  ink: RibbonInk,
  betweenRuns = false,
) {
  const { own, mate } = change
  const { lane1, lane2, graphNodes } = painter
  const { meetsGap1, meetsGap2, nearsGap, pairsElsewhere } = painter
  const dir2 = record.get('strand') === -1 ? -1 : 1
  const ops = graphNodes
    ? differenceOf(change, dir2)
    : betweenRuns
      ? sumsOf(change, dir2)
      : change.ops
  const indels: { op: IndelOp; own: Span; mate: Span }[] = []
  let bp1 = own
  let bp2 = mate
  for (const packed of ops) {
    const len = packed >>> 4
    const op = packed & 0xf
    const from: Span = [bp1, bp2]
    bp1 += op === CIGAR_I ? 0 : len
    bp2 += op === CIGAR_I || op === CIGAR_M ? len * dir2 : 0
    if (
      op !== CIGAR_M &&
      len >= (op === CIGAR_I ? lane2 : lane1).bpPerPx * MIN_INDEL_PX
    ) {
      indels.push({
        op: op === CIGAR_I ? CIGAR_I : op === CIGAR_N ? CIGAR_N : CIGAR_D,
        own: [from[0], bp1],
        mate: [from[1], bp2],
      })
    }
  }
  if (
    indels.length > 0 &&
    !meetsGap1(record.get('refName'), own, bp1) &&
    !meetsGap2(getMate(record)!.refName, mate, bp2) &&
    !nearsGap(record.get('refName'), own, bp1) &&
    !(bp1 > own && pairsElsewhere(record, own, bp1))
  ) {
    for (const indel of indels) {
      addIndel(painter, indel.op, record, indel.own, indel.mate, ink)
    }
  }
}

/** Whether a change skips all of the anchor that `width` px of canvas show */
function skipsAcross(
  record: Feature,
  { ops, own }: IndelChange,
  anchor: Lane,
  width: number,
) {
  const skipped = ops.reduce(
    (bp, packed) => ((packed & 0xf) === CIGAR_I ? bp : bp + (packed >>> 4)),
    0,
  )
  const span = anchor.spanOf(record.get('refName'), own, own + skipped)
  const [lo, hi] = span ? ascending(span) : [0, 0]
  const shown = anchor.baseline.map(line => {
    const [a, b] = ascending(line)
    return [Math.max(a, 0), Math.min(b, width)] as const
  })
  return skipped > 0 && shown.every(([a, b]) => b <= a || (lo <= a && hi >= b))
}

/**
 * False where the record carries no alignment, so the caller draws the
 * ribbon. `lane1` holds the record and `lane2` its mate (`addAcrossHoles`);
 * `ink` draws its matches and `mismatch` its mismatch tiles. Its indels go to
 * `indels`, or are left gaps without it.
 */
function addAlignmentDetail(
  builder: RibbonBuilder,
  feature: Feature,
  ops: Uint32Array | undefined,
  lane1: Lane,
  lane2: Lane,
  ink: RibbonInk,
  mismatch: number,
  indels: IndelPainter | undefined,
  lane1Below = false,
) {
  const mate = feature.get('mate') as LinkMate | undefined
  if (
    ops &&
    mate &&
    (mate.assemblyName === undefined ||
      mate.assemblyName === laneGenome(lane2.assemblyName))
  ) {
    const refName1: string = feature.get('refName')
    const start: number = feature.get('start')
    const dir2 = feature.get('strand') === -1 ? -1 : 1
    const start2 = dir2 === -1 ? mate.end : mate.start
    const tile = { ...ink, kind: KIND_CIGAR_X, color: mismatch }
    const add = (
      start1: number,
      end1: number,
      from2: number,
      to2: number,
      pieceInk: RibbonInk,
    ) => {
      addAcrossHoles(
        builder,
        {
          lane1,
          refName1,
          start1,
          end1,
          lane2,
          refName2: mate.refName,
          from2,
          to2,
        },
        pieceInk,
        lane1Below,
      )
    }
    let match: [number, number, number, number] | undefined
    const flushMatch = () => {
      if (match) {
        const [s1, e1, s2, e2] = match
        add(s1, e1, s2, e2, ink)
        match = undefined
      }
    }
    visitCigarRenderedSegments(
      ops,
      start,
      start2,
      lane1.bpPerPx,
      lane2.bpPerPx,
      1,
      dir2,
      (op, bp1Start, bp1End, bp2Start, bp2End) => {
        if (op !== CIGAR_I && op !== CIGAR_D && op !== CIGAR_N) {
          match = match
            ? [match[0], bp1End, match[2], bp2End]
            : [bp1Start, bp1End, bp2Start, bp2End]
        } else {
          flushMatch()
        }
      },
    )
    flushMatch()
    if (indels) {
      for (const change of indelChanges(feature, ops)) {
        addIndelChange(indels, feature, change, ink)
      }
    }
    const onePx = Math.min(lane1.bpPerPx, lane2.bpPerPx)
    let bp1 = start
    let bp2 = start2
    for (let k = 0; k < ops.length; k++) {
      const len = ops[k]! >>> 4
      const op = ops[k]! & 0xf
      if (op === CIGAR_X && len >= onePx) {
        add(bp1, bp1 + len, bp2, bp2 + len * dir2, tile)
      }
      if (op === CIGAR_RUN) {
        bp1 += len
        bp2 += (ops[++k]! >>> 4) * dir2
      } else if (op === CIGAR_M || op === CIGAR_EQ || op === CIGAR_X) {
        bp1 += len
        bp2 += len * dir2
      } else if (op === CIGAR_D || op === CIGAR_N) {
        bp1 += len
      } else if (op === CIGAR_I) {
        bp2 += len * dir2
      }
    }
    return true
  }
  return false
}

/** by row, the next row down placing each of that row's groups */
function nextPlacedRows(lanes: Lane[]) {
  const below = new Map<string, number>()
  const out: Map<string, number>[] = []
  for (let row = lanes.length - 1; row >= 0; row--) {
    const next = new Map<string, number>()
    for (const key of lanes[row]!.placements.keys()) {
      const at = below.get(key)
      if (at !== undefined) {
        next.set(key, at)
      }
      below.set(key, row)
    }
    out[row] = next
  }
  return out
}

function* laneRecords(lanes: Lane[]) {
  for (const lane of lanes) {
    for (const { features } of lane.placements.values()) {
      yield* features
    }
  }
}

// Every record a ribbon can draw: each lane's placed runs and each lane
// pair's direct links
function* ribbonRecords(
  lanes: Lane[],
  laneLinks: ReadonlyMap<string, LaneLinks> | undefined,
) {
  yield* laneRecords(lanes)
  for (const { links } of laneLinks?.values() ?? []) {
    yield* links
  }
}

/**
 * A placement pair's ribbon in px, cut where a row has a span so both
 * sides end on the bases the pair aligns, in proportion along the pair as
 * the untiled ribbon is drawn; undefined where the cut leaves nothing
 */
function spannedRibbon(
  upper: Lane,
  own: MultiWayPlacement,
  lower: Lane,
  far: MultiWayPlacement,
  orientation: number,
) {
  const reversed = orientation < 0
  const cut = cutToRowSpans({
    lane1: upper,
    refName1: own.refName,
    start1: own.start,
    end1: own.end,
    lane2: lower,
    refName2: far.refName,
    from2: reversed ? far.end : far.start,
    to2: reversed ? far.start : far.end,
  })
  const s1 = cut && upper.spanOf(own.refName, cut.start1, cut.end1)
  const s2 = cut && lower.spanOf(far.refName, cut.from2, cut.to2)
  return s1 && s2 ? ([s1, s2] as const) : undefined
}

export function buildRibbonGeometry({
  stack,
  anchorOps = new Map(),
  laneLinks,
  ribbonColor,
  ribbonColorField,
  attributeRanges = {},
  opacity = {},
  filter = [],
  paint,
  drawCurves,
  rowsVsAnchor = false,
  anchorRecords = [],
  indels = 'matches',
  assemblyGaps = [],
  gapsBeside = NO_GAPS_BESIDE,
  graphNodes = false,
  width = Number.POSITIVE_INFINITY,
}: {
  stack: LaneStack
  /** every record the anchor's window fetched, on screen or not */
  anchorRecords?: readonly Feature[]
  anchorOps?: AlignmentOpsById
  laneLinks: ReadonlyMap<string, LaneLinks> | undefined
  ribbonColor: string
  ribbonColorField?: string
  attributeRanges?: Record<string, AttributeRange>
  /** `ribbons.encoding.opacity` */
  opacity?: SyntenyOpacitySnapshot
  /** `ribbons.filter`: a ribbon failing it draws nothing */
  filter?: readonly FieldPredicate[]
  paint?: SyntenyColorPaint
  drawCurves: boolean
  /** each gutter draws its lower lane against the anchor, as a star source states it */
  rowsVsAnchor?: boolean
  /**
   * `ribbons.indels` resolved: the indels inside each alignment in their op's
   * color (`full`), left as gaps (`matches`), or drawn over by one ribbon a
   * run (`off`)
   */
  indels?: IndelsDrawing
  /** the gaps in the lanes' assemblies, which no indel is painted across */
  assemblyGaps?: readonly AssemblyGap[]
  /** what the alignments of `anchorRecords` have either side of their runs */
  gapsBeside?: GapsBesideById
  /**
   * the records join walks of a graph, whose key says what a genome skips and
   * not what an alignment deletes
   */
  graphNodes?: boolean
  /** px of the canvas, from the stack's origin */
  width?: number
}): RibbonGeometry {
  const { lanes, glyphHeight } = stack
  const sourceBlocks = sourceBlocksOf(
    new Set([...ribbonRecords(lanes, laneLinks), ...anchorRecords]),
  )
  const paintedIndels: PaintedIndel[] = []
  const paintsIndels = indels === 'full'
  const recordsOf = Map.groupBy(
    paintsIndels ? new Set([...anchorRecords, ...laneRecords(lanes)]) : [],
    r => getMate(r)?.assemblyName,
  )
  // all that a lane stands for: a genome on every contig, a contig wherever the
  // window finds it, and of a piece what it places
  const recordsReadFor = (lane: Lane) => {
    const { assemblyName, refName, piece } = laneOf(lane.assemblyName)
    return piece === undefined
      ? (recordsOf.get(assemblyName) ?? []).filter(
          r =>
            refName === undefined ||
            lane.canon(getMate(r)!.refName) === lane.canon(refName),
        )
      : [...laneRecords([lane])]
  }
  const gapTestOf = assemblyGapTest(assemblyGaps)
  // A graph can match a few bases of a contig between a gap in it and a skip: 2
  // of Wolf_GW.2's stand between 100 N and 24 kb of canFam4, which the gap may
  // hold. So along the anchor a gap reaches as far to either side as it has N
  const nearGapTestOf = assemblyGapTest(
    assemblyGaps.map(({ assemblyName, n, anchor }) => ({
      assemblyName,
      n,
      anchor,
      refName: anchor.refName,
      start: anchor.start - n,
      end: anchor.end + n,
    })),
  )
  const alignmentOf = (held: AlignmentOpsById | undefined, record: Feature) =>
    indels === 'off' ? undefined : held?.get(record.id())
  const pairsOf = Map.groupBy(sourceBlocks.keys(), pair =>
    sourceBlocks.get(pair),
  )
  const painting = {
    field: ribbonColorField,
    ribbonColor,
    attributeRanges,
    opacity,
    paint,
  }
  const paintOf = ribbonPaintOf({
    ...painting,
    records: ribbonRecords(lanes, laneLinks),
    filter,
  })
  // a block draws where one of its pairs passes the filter, so it runs none
  let paintBlockOf: ReturnType<typeof ribbonPaintOf> | undefined
  const mismatch = mismatchColor(ribbonColorField)
  const cells = new Map<string, MultiWayCell>()
  const layers: RibbonLayer[] = []
  const underlayCells = new Map<string, MultiWayCell>()
  const underlayLayers: RibbonLayer[] = []
  const targets: RibbonTarget[] = []
  const groupTarget = new Map<string, number>()
  const linkTarget = new Map<string, number>()
  const pairs = new Map<string, readonly (RibbonPair | undefined)[]>()
  const anchorRow = anchorRowIn(lanes)
  const anchor = lanes[anchorRow]
  const nextRows = nextPlacedRows(lanes)
  const targetOfGroup = (key: string, group: PlacedGroup) => {
    let idx = groupTarget.get(key)
    if (idx === undefined) {
      idx = targets.length
      const at = group.anchor
      targets.push({
        feature: group.feature,
        groupKey: key,
        get label() {
          return at
            ? lines(
                at.name,
                anchor && locOn(anchor, at.refName, at.start, at.end),
              )
            : lines(
                group.feature.get('name'),
                anchor && `not in ${anchor.label}`,
              )
        },
      })
      groupTarget.set(key, idx)
    }
    return idx
  }
  let paintUnplaced: ReturnType<typeof ribbonPaintOf> | undefined
  const unplacedInk = (run: Feature): RibbonInk | undefined => {
    paintUnplaced ??= ribbonPaintOf({
      ...painting,
      records: anchorRecords,
      filter,
    })
    const color = paintUnplaced(run, run.get('strand') === -1 ? -1 : 1)
    if (color === undefined || color >>> 24 === 0) {
      return undefined
    }
    let target = linkTarget.get(run.id())
    if (target === undefined) {
      target = targets.length
      linkTarget.set(run.id(), target)
      targets.push({ feature: run, linkId: run.id(), label: '' })
    }
    return { kind: KIND_BASE, target, color }
  }
  for (const pair of lanePairs(lanes, glyphHeight)) {
    const { row } = pair
    // read against the anchor, a gutter away from it draws its far lane
    // against the anchor's rule beside the near one
    const belowAnchor = rowsVsAnchor && row > anchorRow
    const aboveAnchor = rowsVsAnchor && row + 1 < anchorRow
    const upper = belowAnchor ? anchor! : pair.upper
    const lower = aboveAnchor ? anchor! : pair.lower
    const lowerRow = aboveAnchor ? anchorRow : row + 1
    const y1 = belowAnchor ? anchorRuleY(pair.upper, stack.bandHeight) : pair.y1
    const y2 = aboveAnchor ? anchorRuleAboveY(pair.lower) : pair.y2
    const ribbons = new RibbonBuilder()
    const bridges = new Map<number, RibbonBuilder>()
    const underlay = new RibbonBuilder()
    const underlaid = new Set<Feature>()
    // its own cell under the ribbons, so one crossing an indel stays whole
    const mateLane = lower.isAnchor ? upper : lower
    const indelPainter = paintsIndels
      ? {
          builder: new RibbonBuilder(),
          painted: paintedIndels,
          lane1: lower.isAnchor ? lower : upper,
          lane2: mateLane,
          lane1Below: lower.isAnchor,
          meetsGap1: gapTestOf(lower.isAnchor ? lower : upper),
          meetsGap2: gapTestOf(mateLane),
          nearsGap:
            graphNodes && (upper.isAnchor || lower.isAnchor)
              ? nearGapTestOf({
                  assemblyName: mateLane.assemblyName,
                  canon: (lower.isAnchor ? lower : upper).canon,
                })
              : NOWHERE,
          pairsElsewhere:
            graphNodes && (upper.isAnchor || lower.isAnchor)
              ? pairedByAnother(recordsReadFor(mateLane), anchorOps)
              : NOWHERE,
          graphNodes,
        }
      : undefined
    const tiledInks = new Map<Feature, RibbonInk>()
    for (const [
      key,
      { group, spans, orientations, intervals, features },
    ] of upper.placements) {
      const toRow = lower.placements.has(key)
        ? lowerRow
        : !rowsVsAnchor && groupSpansLanes(group)
          ? nextRows[row]!.get(key)
          : undefined
      const far =
        toRow === undefined ? undefined : lanes[toRow]!.placements.get(key)
      if (toRow === undefined || !far) {
        continue
      }
      const farLane = lanes[toRow]!
      const bridged = toRow !== lowerRow
      let builder = ribbons
      if (bridged) {
        builder = bridges.get(toRow) ?? new RibbonBuilder()
        bridges.set(toRow, builder)
      }
      const direct =
        (upper.isAnchor || farLane.isAnchor) &&
        !bridged &&
        spans.length === 1 &&
        far.spans.length === 1
      spans.forEach((s1, i) => {
        far.spans.forEach((s2, j) => {
          const record = farLane.isAnchor ? features[i]! : far.features[j]!
          const strand = orientations[i]! * far.orientations[j]!
          const painted = statedTogether(intervals[i], far.intervals[j])
            ? paintOf(
                record,
                strand,
                strand *
                  turnOf(upper, intervals[i]!) *
                  turnOf(farLane, far.intervals[j]!),
              )
            : undefined
          const block =
            painted !== undefined &&
            !bridged &&
            (upper.isAnchor || farLane.isAnchor)
              ? sourceBlocks.get(record)
              : undefined
          const blockMate = block && getMate(block)
          if (block && blockMate && !underlaid.has(block)) {
            underlaid.add(block)
            const reversed = block.get('strand') === -1
            paintBlockOf ??= ribbonPaintOf({
              ...painting,
              records: new Set(sourceBlocks.values()),
              filter: [],
            })
            const own = {
              refName: block.get('refName'),
              start: block.get('start'),
              end: block.get('end'),
            }
            const [top, bottom] = upper.isAnchor
              ? [own, blockMate]
              : [blockMate, own]
            const blockStrand = reversed ? -1 : 1
            const fill = paintBlockOf(
              block,
              blockStrand,
              blockStrand * turnOf(upper, top) * turnOf(farLane, bottom),
            )
            if (fill !== undefined) {
              const idx = targets.length
              linkTarget.set(block.id(), idx)
              targets.push({
                feature: block,
                linkId: block.id(),
                get label() {
                  return [
                    locOn(upper, top.refName, top.start, top.end),
                    locOn(farLane, bottom.refName, bottom.start, bottom.end),
                  ].join('\n')
                },
              })
              const ink = {
                kind: KIND_BASE,
                target: idx,
                color: withAbgrAlpha(
                  fill,
                  Math.round((fill >>> 24) * UNDERLAY_ALPHA),
                ),
              }
              const whole = {
                lane1: upper.isAnchor ? upper : farLane,
                refName1: own.refName,
                start1: own.start,
                end1: own.end,
                lane2: upper.isAnchor ? farLane : upper,
                refName2: blockMate.refName,
                from2: reversed ? blockMate.end : blockMate.start,
                to2: reversed ? blockMate.start : blockMate.end,
              }
              for (const piece of cutToRegions(whole, pairsOf.get(block)!)) {
                addAcrossHoles(underlay, piece, ink, !upper.isAnchor)
              }
            }
          }
          if (painted !== undefined) {
            const fill = bridged
              ? withAbgrAlpha(
                  painted,
                  Math.round((painted >>> 24) * BRIDGE_ALPHA),
                )
              : painted
            const ink = {
              kind: KIND_BASE,
              target: targetOfGroup(key, group),
              color: fill,
              pair: { record, upperRun: i, lowerRun: j },
            }
            const tiled =
              direct &&
              fill >>> 24 !== 0 &&
              addAlignmentDetail(
                builder,
                record,
                alignmentOf(anchorOps, record),
                farLane.isAnchor ? farLane : upper,
                farLane.isAnchor ? upper : farLane,
                ink,
                mismatch,
                indelPainter,
                farLane.isAnchor,
              )
            if (tiled) {
              tiledInks.set(record, ink)
            }
            const cut = tiled
              ? undefined
              : upper.span || farLane.span
                ? spannedRibbon(
                    upper,
                    intervals[i]!,
                    farLane,
                    far.intervals[j]!,
                    orientations[i]! * far.orientations[j]!,
                  )
                : ([s1, s2] as const)
            if (cut && isArrayRecord(record)) {
              builder.add(ascending(cut[0]), ascending(cut[1]), ink)
            } else if (cut) {
              builder.add(cut[0], cut[1], ink)
            }
          }
        })
      })
    }
    const pairLinks =
      !pair.upper.isAnchor && !pair.lower.isAnchor && !rowsVsAnchor
        ? laneLinks?.get(lanePairKey(upper.assemblyName, lower.assemblyName))
        : undefined
    for (const link of pairLinks?.links ?? []) {
      const mate = getMate(link)
      if (!mate || isWithoutRibbonRecord(link)) {
        continue
      }
      const s1 = upper.spanOf(
        link.get('refName'),
        link.get('start'),
        link.get('end'),
      )
      const s2 = lower.spanOf(mate.refName, mate.start, mate.end)
      const strand = link.get('strand') === -1 ? -1 : 1
      const fill =
        s1 && s2
          ? paintOf(
              link,
              strand,
              strand *
                turnOf(upper, {
                  refName: link.get('refName'),
                  start: link.get('start'),
                  end: link.get('end'),
                }) *
                turnOf(lower, mate),
            )
          : undefined
      if (s1 && s2 && fill !== undefined) {
        const idx = targets.length
        linkTarget.set(link.id(), idx)
        targets.push({
          feature: link,
          linkId: link.id(),
          get label() {
            return [
              locOn(
                upper,
                link.get('refName'),
                link.get('start'),
                link.get('end'),
              ),
              locOn(lower, mate.refName, mate.start, mate.end),
            ].join('\n')
          },
        })
        const ink = { kind: KIND_BASE, target: idx, color: fill }
        const tiled =
          fill >>> 24 !== 0 &&
          addAlignmentDetail(
            ribbons,
            link,
            alignmentOf(pairLinks?.ops, link),
            upper,
            lower,
            ink,
            mismatch,
            indelPainter,
          )
        if (tiled) {
          tiledInks.set(link, ink)
        } else {
          const reversed = link.get('strand') === -1
          addAcrossHoles(
            ribbons,
            {
              lane1: upper,
              refName1: link.get('refName'),
              start1: link.get('start'),
              end1: link.get('end'),
              lane2: lower,
              refName2: mate.refName,
              from2: reversed ? mate.end : mate.start,
              to2: reversed ? mate.start : mate.end,
            },
            ink,
          )
        }
      }
    }
    if (indelPainter) {
      const { lane1, lane2 } = indelPainter
      const own = lane1.isAnchor
        ? (recordsOf.get(laneGenome(lane2.assemblyName)) ?? [])
        : (pairLinks?.links ?? [])
      // a genome's lane with none of its bases on screen has no ribbon there,
      // and still skips what one of its records skips from edge to edge
      const unplaced =
        lane1.isAnchor && !lane2.frame && !isCopyLane(lane2.assemblyName)
      const gapsOf = (run: Feature) =>
        (lane1.isAnchor ? gapsBeside : pairLinks?.gapsBeside)?.get(run.id())
      const keyOf = (run: Feature, change: IndelChange) =>
        JSON.stringify([run.get('recordId') ?? run.id(), change])
      const keysOn = (side: 'before' | 'after') =>
        new Set(
          own.flatMap(run => {
            const change = gapsOf(run)?.[side]
            return change ? [keyOf(run, change)] : []
          }),
        )
      // the gap between two runs is stated by both
      const stated = keysOn('before')
      const between = new Set([...keysOn('after')].filter(k => stated.has(k)))
      const seen = new Set<string>()
      for (const run of own) {
        const { before, after } = gapsOf(run) ?? {}
        for (const change of [before, after]) {
          const ink =
            change &&
            (tiledInks.get(run) ??
              (unplaced && skipsAcross(run, change, lane1, width)
                ? unplacedInk(run)
                : undefined))
          const key = ink && keyOf(run, change)
          if (key && !seen.has(key)) {
            seen.add(key)
            addIndelChange(indelPainter, run, change, ink, between.has(key))
          }
        }
      }
    }
    if (underlay.count > 0) {
      underlayCells.set(underlayKey(row), underlay.build())
      underlayLayers.push({
        kind: 'ribbons',
        key: underlayKey(row),
        yTop: y1,
        height: y2 - y1,
        curves: drawCurves,
        rows: [belowAnchor ? anchorRow : row, lowerRow],
      })
    }
    if (indelPainter && indelPainter.builder.count > 0) {
      const { builder } = indelPainter
      underlayCells.set(indelsKey(row), builder.build())
      pairs.set(indelsKey(row), builder.pairs)
      underlayLayers.push({
        kind: 'ribbons',
        key: indelsKey(row),
        yTop: y1,
        height: y2 - y1,
        curves: drawCurves,
        rows: [belowAnchor ? anchorRow : row, lowerRow],
      })
    }
    const key = ribbonsKey(row)
    cells.set(key, ribbons.build())
    pairs.set(key, ribbons.pairs)
    layers.push({
      kind: 'ribbons',
      key,
      yTop: y1,
      height: y2 - y1,
      curves: drawCurves,
      rows: [belowAnchor ? anchorRow : row, lowerRow],
    })
    for (const [toRow, builder] of bridges) {
      const bridgeKey = ribbonsKey(row, toRow)
      cells.set(bridgeKey, builder.build())
      pairs.set(bridgeKey, builder.pairs)
      layers.push({
        kind: 'ribbons',
        key: bridgeKey,
        yTop: y1,
        height: lanes[toRow]!.layerTop - y1,
        curves: drawCurves,
        rows: [row, toRow],
      })
    }
  }
  return {
    cells: new Map([...underlayCells, ...cells]),
    layers: [...underlayLayers, ...layers],
    targets,
    groupTarget,
    linkTarget,
    pairs,
    indels: paintedIndels,
  }
}

/** the ticks of `xs` a lane's line runs under, so none stands past its end */
function onBaseline({ baseline }: Lane, xs: readonly number[]) {
  return xs.filter(x => baseline.some(([x1, x2]) => x >= x1 && x <= x2))
}

export interface TickGeometry {
  cells: Map<string, MultiWayCell>
  layers: RibbonLayer[]
}

export function buildTickGeometry({
  stack,
  tickIntervalBp,
  width,
  color,
}: {
  stack: LaneStack
  tickIntervalBp: number
  width: number
  color: string
}): TickGeometry {
  const ink = { kind: KIND_MARKER, target: 0, color: cssColorToABGR(color) }
  const cells = new Map<string, MultiWayCell>()
  const layers: RibbonLayer[] = []
  stack.lanes.forEach((lane, row) => {
    if (!lane.frame) {
      return
    }
    const ticks = new RibbonBuilder()
    for (const x of onBaseline(
      lane,
      rowFramesOf(lane.frame).flatMap(frame =>
        frameTickXs(frame, tickIntervalBp, width),
      ),
    )) {
      ticks.add([x, x], [x, x], ink)
    }
    const key = ticksKey(row)
    cells.set(key, ticks.build())
    layers.push({
      kind: 'ribbons',
      key,
      yTop: lane.bandTop,
      height: stack.bandHeight,
      curves: false,
      rows: [row, row],
    })
  })
  return { cells, layers }
}

function toU32(px: number) {
  return Math.max(0, Math.round(PX_ORIGIN + px))
}

class GlyphBuilder {
  rectPositions: number[] = []
  rectYs: number[] = []
  rectHeights: number[] = []
  rectColors: number[] = []
  rectStrands: number[] = []
  rectFlags: number[] = []
  linePositions: number[] = []
  lineYs: number[] = []
  lineColors: number[] = []
  lineHeights: number[] = []
  lineDirections: number[] = []
  arrowXs: number[] = []
  arrowYs: number[] = []
  arrowHeights: number[] = []
  arrowWidths: number[] = []
  arrowDirections: number[] = []
  arrowColors: number[] = []
  hits: GlyphHit[] = []
  outlineColor = 0

  rect(
    x1: number,
    x2: number,
    y: number,
    height: number,
    color: number,
    flags = 0,
  ) {
    this.rectPositions.push(toU32(Math.min(x1, x2)), toU32(Math.max(x1, x2)))
    this.rectYs.push(y)
    this.rectHeights.push(height)
    this.rectColors.push(color)
    this.rectStrands.push(0)
    this.rectFlags.push(flags)
  }

  line(
    x1: number,
    x2: number,
    y: number,
    height: number,
    direction: number,
    color: number,
  ) {
    this.linePositions.push(toU32(x1), toU32(x2))
    this.lineYs.push(y)
    this.lineHeights.push(height)
    this.lineDirections.push(direction)
    this.lineColors.push(color)
  }

  arrow(
    x: number,
    widthPx: number,
    y: number,
    height: number,
    direction: number,
    color: number,
  ) {
    this.arrowXs.push(toU32(x))
    this.arrowYs.push(y)
    this.arrowHeights.push(height)
    this.arrowWidths.push(Math.round(widthPx))
    this.arrowDirections.push(direction)
    this.arrowColors.push(color)
  }

  build(): LaneGlyphData {
    return {
      rectPositions: Uint32Array.from(this.rectPositions),
      rectYs: Float32Array.from(this.rectYs),
      rectHeights: Float32Array.from(this.rectHeights),
      rectColors: Uint32Array.from(this.rectColors),
      rectStrands: Float32Array.from(this.rectStrands),
      rectDensityFade: Uint32Array.from(this.rectFlags),
      linePositions: Uint32Array.from(this.linePositions),
      lineYs: Float32Array.from(this.lineYs),
      lineColors: Uint32Array.from(this.lineColors),
      lineHeights: Float32Array.from(this.lineHeights),
      lineDirections: Int8Array.from(this.lineDirections),
      arrowXs: Uint32Array.from(this.arrowXs),
      arrowYs: Float32Array.from(this.arrowYs),
      arrowHeights: Float32Array.from(this.arrowHeights),
      arrowWidthsBp: Uint32Array.from(this.arrowWidths),
      arrowGene: new Uint8Array(this.arrowXs.length).fill(1),
      arrowDirections: Int8Array.from(this.arrowDirections),
      arrowColors: Uint32Array.from(this.arrowColors),
      outlineColor: this.outlineColor,
      hits: this.hits,
    }
  }
}

/**
 * Reads the lane geometry alone, so a pan, zoom or settle keeps this cell's
 * identity and its upload. On a page of the paper, the paper starts at the
 * first gutter so every gutter sits on the same ground, and the stripes cover
 * lane bodies, never a gutter. No `stripe` draws none.
 */
export function buildBandCell({
  rows,
  glyphHeight,
  width,
  paper,
  stripe,
  page,
}: {
  rows: LaneBand[]
  glyphHeight: number
  width: number
  paper: string
  stripe: string | undefined
  page: string
}): LaneGlyphData {
  const paperColor = cssColorToABGR(paper)
  const stripeColor = stripe && cssColorToABGR(stripe)
  const glyphs = new GlyphBuilder()
  const first = rows[0]
  const last = rows.at(-1)
  if (first && last) {
    const top =
      cssColorToABGR(page) === paperColor ? first.glyphTop + glyphHeight : 0
    glyphs.rect(0, width, top, last.bandEnd - top, paperColor)
  }
  rows.forEach((band, row) => {
    if (stripeColor && row % 2 === 1) {
      const bodyEnd = band.glyphTop + glyphHeight
      glyphs.rect(0, width, band.layerTop, bodyEnd - band.layerTop, stripeColor)
    }
  })
  return glyphs.build()
}

export interface LaneGlyphColors {
  genes: GeneColors
  boxes: GeneColors
  stroke: string
  divider: string
  /** an alignment lane's own sequence, the bar under its ribbons */
  sequence: string
}

export const SEQUENCE_BAR_PX = 3

/** a gene lane's baseline is its gene row's centre line */
export function drawsSequenceBar(lane: Lane) {
  return (
    !lane.isAnchor &&
    lane.frame !== undefined &&
    [...lane.placements.values()].some(
      ({ group }) => !isNamedRecord(group.feature),
    )
  )
}

function onCanvas(span: Span, [left, right]: Span) {
  return (
    Math.max(span[0], span[1]) >= left && Math.min(span[0], span[1]) <= right
  )
}

/**
 * the px the rect pass draws an ascending span over: it packs the ends to
 * whole px and draws two that meet, or stand closer than its minimum, that wide
 */
function drawnRectSpan([x1, x2]: Span): Span {
  if (x2 - x1 >= MIN_RECT_WIDTH_PX) {
    return [x1, x2]
  }
  const left = Math.round(x1)
  const right = Math.round(x2)
  return left === right
    ? [left - MIN_RECT_WIDTH_PX / 2, left + MIN_RECT_WIDTH_PX / 2]
    : [left, Math.max(left + MIN_RECT_WIDTH_PX, right)]
}

export interface LaneCells {
  glyphs: LaneGlyphData
  boxes: LaneGlyphData
  boxNames: NamedSpan[]
  geneGroups: Map<string, string>
}

export interface DrawnGene {
  gene: LaneGene
  span: Span
  cluster?: string
}

interface LaneBox {
  key: string
  span: Span
  interval: MultiWayPlacement
  feature: Feature
}

/**
 * Claims in the lane's own bp, so a gene straddling the edge claims one group
 * whatever the frame clips off it. Of the rows covering a placement alike, the
 * first claims it, so gene rows go ahead of the mRNA and CDS rows a file writes
 * for the same locus with no parent.
 */
export function claimPlacements(lane: Lane, drawn: DrawnGene[]) {
  const onRef = new Map<string, { spans: Span[]; drawn: DrawnGene[] }>()
  const geneRowsFirst = drawn.toSorted(
    (a, b) =>
      Number(isGeneRow(b.gene.feature)) - Number(isGeneRow(a.gene.feature)),
  )
  for (const d of geneRowsFirst) {
    const transcript = d.gene.drawn
    const ref = lane.canon(d.gene.feature.get('refName'))
    const genes = onRef.get(ref) ?? { spans: [], drawn: [] }
    genes.spans.push([transcript.get('start'), transcript.get('end')])
    genes.drawn.push(d)
    onRef.set(ref, genes)
  }
  const covering = new Map(
    [...onRef].map(([ref, genes]) => [
      ref,
      { cover: annotatedSpans(genes.spans), drawn: genes.drawn },
    ]),
  )
  const widest = new Map<DrawnGene, number>()
  const boxes: LaneBox[] = []
  for (const [key, { group, spans, intervals, features }] of lane.placements) {
    intervals.forEach(({ refName, start, end }, i) => {
      const genes = covering.get(lane.canon(refName))
      const cover = genes?.cover([start, end])
      if (genes && cover) {
        const gene = genes.drawn[cover.index]!
        if (cover.overlap > (widest.get(gene) ?? 0)) {
          widest.set(gene, cover.overlap)
          gene.cluster = key
        }
      } else if (isNamedRecord(group.feature)) {
        boxes.push({
          key,
          span: spans[i]!,
          interval: intervals[i]!,
          feature: features[i]!,
        })
      }
    })
  }
  return boxes
}

/**
 * With strands split, a gene reading rightwards on screen takes the upper half
 * and one reading leftwards the lower; a strandless gene takes the upper.
 */
function geneRow(lane: Lane, glyphHeight: number, pxDir: number) {
  if (lane.strandRows === undefined) {
    return { top: lane.glyphTop, height: glyphHeight }
  }
  const height = (glyphHeight - STRAND_GAP_PX) / 2
  return {
    top:
      pxDir * lane.strandRows < 0
        ? lane.glyphTop + glyphHeight - height
        : lane.glyphTop,
    height,
  }
}

const SUBROW_GAP_PX = 1
const MIN_SUBROW_PX = 3

export interface GeneRow {
  top: number
  height: number
}

export interface PlacedGene extends DrawnGene {
  row: GeneRow
}

interface SubRowSpan {
  lo: number
  hi: number
  subRow: number
}

/** the fewest sub-rows: first-fit in start order */
function firstFitByStart(spans: SubRowSpan[]) {
  const ends: number[] = []
  for (const span of spans.toSorted((a, b) => a.lo - b.lo)) {
    const free = ends.findIndex(end => end <= span.lo)
    span.subRow = free === -1 ? ends.length : free
    ends[span.subRow] = span.hi
  }
  return ends.length
}

/** `row` is sorted by `lo` and holds no overlap */
function insertIfClear(row: SubRowSpan[], span: SubRowSpan) {
  const found = row.findIndex(r => r.lo >= span.lo)
  const at = found === -1 ? row.length : found
  const prev = row[at - 1]
  const next = row[at]
  const clear =
    (prev === undefined || prev.hi <= span.lo) &&
    (next === undefined || span.hi <= next.lo)
  if (clear) {
    row.splice(at, 0, span)
  }
  return clear
}

/**
 * Past the cap, the shortest genes take the clear sub-rows and the longest
 * share the last, so a long ncRNA or readthrough leaves whole the coding genes
 * it spans.
 */
function shortestClear(spans: SubRowSpan[], cap: number) {
  const clear: SubRowSpan[][] = Array.from({ length: cap - 1 }, () => [])
  for (const span of spans.toSorted((a, b) => a.hi - a.lo - (b.hi - b.lo))) {
    const free = clear.findIndex(row => insertIfClear(row, span))
    span.subRow = free === -1 ? cap - 1 : free
  }
  return cap
}

/**
 * Genes overlapping on one strand row stack in as many sub-rows as stay
 * MIN_SUBROW_PX tall: first-fit in start order where that fits, else shortest
 * first into all but the last, which takes the rest. Packs every gene with a
 * span, not only those on canvas, so a scroll keeps each gene's sub-row.
 */
function geneSubRows(lane: Lane, glyphHeight: number, genes: DrawnGene[]) {
  const byRow = new Map<number, { row: GeneRow; rowGenes: DrawnGene[] }>()
  for (const d of genes) {
    const row = geneRow(lane, glyphHeight, genePxDir(d.gene, d.span))
    const entry = byRow.get(row.top) ?? { row, rowGenes: [] }
    entry.rowGenes.push(d)
    byRow.set(row.top, entry)
  }
  return [...byRow.values()].flatMap(({ row, rowGenes }) => {
    const cap = Math.max(
      1,
      Math.floor(
        (row.height + SUBROW_GAP_PX) / (MIN_SUBROW_PX + SUBROW_GAP_PX),
      ),
    )
    const spans = rowGenes.map(d => ({
      d,
      lo: Math.min(...d.span),
      hi: Math.max(...d.span),
      subRow: 0,
    }))
    const fewest = firstFitByStart(spans)
    const count = fewest <= cap ? fewest : shortestClear(spans, cap)
    const height = (row.height - (count - 1) * SUBROW_GAP_PX) / count
    return spans.map(({ d, subRow }): PlacedGene => ({
      ...d,
      row: { top: row.top + subRow * (height + SUBROW_GAP_PX), height },
    }))
  })
}

export const ANCHOR_RULE_KEY = 'anchorRule'

/** where the anchor's line lies from every lane it is drawn for */
export type AnchorLineSide = 'above' | 'below' | 'beside'

/**
 * The anchor's axis beside each lane whose gutter away from the anchor reads
 * it, on the anchor's map, so a lane's nudge or flip leaves it where the anchor
 * is.
 */
export function buildAnchorRule({
  stack,
  ticks,
  stroke,
}: {
  stack: LaneStack
  ticks: readonly number[]
  stroke: string
}) {
  const { lanes, bandHeight } = stack
  const anchorRow = anchorRowIn(lanes)
  const anchor = lanes[anchorRow]
  const spans = anchor?.baseline ?? []
  const xs = anchor ? onBaseline(anchor, ticks) : []
  const color = cssColorToABGR(stroke)
  const glyphs = new GlyphBuilder()
  // the anchor lane is itself beside its two neighbours
  const below = lanes.slice(1, anchorRow).map(lane => ({
    y: anchorRuleAboveY(lane),
    tickTop: anchorRuleAboveY(lane),
  }))
  const above = lanes.slice(anchorRow + 1, -1).map(lane => {
    const y = anchorRuleY(lane, bandHeight)
    return { y, tickTop: y - ANCHOR_RULE_TICK_PX }
  })
  for (const { y, tickTop } of [...below, ...above]) {
    for (const [x1, x2] of spans) {
      glyphs.line(x1, x2, y, 0, 0, color)
    }
    for (const x of xs) {
      glyphs.rect(x, x + 1, tickTop, ANCHOR_RULE_TICK_PX, color)
    }
  }
  const cells = new Map<string, MultiWayCell>([
    [ANCHOR_RULE_KEY, { kind: 'glyphs', data: glyphs.build() }],
  ])
  const layer: GlyphLayer = {
    kind: 'glyphs',
    key: ANCHOR_RULE_KEY,
    row: anchorRow,
  }
  const side: AnchorLineSide | undefined =
    spans.length === 0 || below.length + above.length === 0
      ? undefined
      : below.length === 0
        ? 'above'
        : above.length === 0
          ? 'below'
          : 'beside'
  return { cells, layer, side }
}

/** the genes a lane draws, clipped to its reach, each in its sub-row */
export function drawnGenesOf(
  lane: Lane,
  genes: readonly LaneGene[],
  glyphHeight: number,
  width: number,
) {
  const reach = laneReachPx(lane.frame, width)
  const placed: DrawnGene[] = []
  for (const gene of genes) {
    const transcript = gene.drawn
    const read = withinRead(
      lane,
      gene.feature.get('refName'),
      transcript.get('start'),
      transcript.get('end'),
    )
    const span =
      read && lane.spanOf(gene.feature.get('refName'), read.start, read.end)
    if (span !== undefined) {
      placed.push({ gene, span })
    }
  }
  return geneSubRows(lane, glyphHeight, placed).filter(d =>
    onCanvas(d.span, reach),
  )
}

/** a drawn gene's boxes and introns in px, cut at the lane's holes */
export function drawnGeneGeometry(lane: Lane, { gene, span }: DrawnGene) {
  const refName = gene.feature.get('refName')
  return geneGlyphGeometry(gene, span, (start, end) =>
    readSpansOf(lane, refName, start, end),
  )
}

/**
 * Two cells, because `outlineColor` is a per-cell uniform: the boxes take the
 * lane's stroke and the genes none.
 */
export function buildLaneCells({
  lane,
  genes,
  glyphHeight,
  width,
  colors,
}: {
  lane: Lane
  genes: LaneGene[]
  glyphHeight: number
  width: number
  colors: LaneGlyphColors
}): LaneCells {
  const glyphs = new GlyphBuilder()
  const boxes = new GlyphBuilder()
  const y = lane.glyphTop
  // rect takes the box top, line and arrow its centre, as in the feature track
  const centerY = y + glyphHeight / 2
  const stroke = cssColorToABGR(colors.stroke)
  boxes.outlineColor = stroke
  const divider = cssColorToABGR(colors.divider)
  if (genes.length === 0 && drawsSequenceBar(lane)) {
    const bar = cssColorToABGR(colors.sequence)
    for (const [x1, x2] of lane.baseline) {
      glyphs.rect(x1, x2, centerY - SEQUENCE_BAR_PX / 2, SEQUENCE_BAR_PX, bar)
    }
  } else {
    for (const [x1, x2] of lane.baseline) {
      glyphs.line(x1, x2, centerY, glyphHeight, 0, divider)
    }
  }

  const drawn = drawnGenesOf(lane, genes, glyphHeight, width)
  const unclaimed = claimPlacements(lane, drawn)
  // longest first, so a short gene sharing an overflow sub-row paints and hits on top
  const paintOrder = drawn.toSorted(
    (a, b) => Math.abs(b.span[1] - b.span[0]) - Math.abs(a.span[1] - a.span[0]),
  )

  for (const { gene, span, cluster, row } of paintOrder) {
    const { feature } = gene
    const refName = feature.get('refName')
    const { left, right, pxDir, pieces, full, thin, introns } =
      drawnGeneGeometry(lane, { gene, span })
    const fill = colors.genes.fill(gene, cluster)
    const utrColor = colors.genes.utr(feature, fill)
    const rowCenter = row.top + row.height / 2
    for (const [x1, x2] of introns) {
      glyphs.line(x1, x2, rowCenter, row.height, pxDir, stroke)
    }
    for (const [x1, x2] of thin) {
      glyphs.rect(x1, x2, row.top, row.height, utrColor, RECT_FLAG_INSET)
    }
    for (const [x1, x2] of full) {
      glyphs.rect(x1, x2, row.top, row.height, fill.packed)
    }
    const whole = lane.spanOf(
      refName,
      gene.drawn.get('start'),
      gene.drawn.get('end'),
    )
    const arrowEndRead =
      whole !== undefined &&
      Math.abs(
        pxDir === 1
          ? right - Math.max(whole[0], whole[1])
          : left - Math.min(whole[0], whole[1]),
      ) < 0.5
    // every lane here is a gene, so the passes cull an arrow below the gene gate
    if (pxDir !== 0 && arrowEndRead) {
      glyphs.arrow(
        pxDir === 1 ? right : left,
        right - left,
        rowCenter,
        row.height,
        pxDir,
        stroke,
      )
    }
    const name = getFeatureName(feature)
    const transcriptName = getFeatureName(gene.drawn)
    const label = () =>
      lines(
        name,
        transcriptName === name ? undefined : transcriptName,
        locOn(lane, refName, feature.get('start'), feature.get('end')),
      )
    const locus = {
      refName,
      start: feature.get('start'),
      end: feature.get('end'),
      name: name ?? transcriptName ?? refName,
    }
    for (const piece of pieces) {
      const [x1, x2] = drawnRectSpan(piece)
      glyphs.hits.push({
        x1,
        x2,
        y1: row.top,
        y2: row.top + row.height,
        lane: lane.label,
        feature,
        groupKey: cluster,
        get label() {
          return label()
        },
        fill,
        locus,
      })
    }
  }

  const boxNames: NamedSpan[] = []
  for (const unplaced of unclaimed) {
    const { key, span, interval, feature } = unplaced
    const { name } = interval
    const fill = colors.boxes.fill(unplaced, key)
    const [boxLeft, boxRight] = span[0] <= span[1] ? span : [span[1], span[0]]
    if (name) {
      boxNames.push({
        id: `box:${key}:${interval.refName}:${interval.start}`,
        name,
        group: key,
        left: boxLeft,
        right: boxRight,
      })
    }
    const box: Span = [boxLeft, Math.max(boxLeft + 1, boxRight)]
    const [x1, x2] = drawnRectSpan(box)
    boxes.rect(
      ...box,
      y + 1,
      Math.max(1, glyphHeight - 2),
      withAbgrAlpha(fill.packed, BOX_ALPHA),
    )
    boxes.hits.push({
      x1,
      x2,
      y1: y,
      y2: y + glyphHeight,
      lane: lane.label,
      feature,
      groupKey: key,
      get label() {
        return lines(
          name ?? key,
          locOn(lane, interval.refName, interval.start, interval.end),
        )
      },
      fill,
      locus: {
        refName: interval.refName,
        start: interval.start,
        end: interval.end,
        name: name ?? key,
      },
    })
  }
  const geneGroups = new Map<string, string>()
  for (const { gene, cluster } of drawn) {
    if (cluster !== undefined) {
      geneGroups.set(gene.feature.id(), cluster)
    }
  }
  return { glyphs: glyphs.build(), boxes: boxes.build(), boxNames, geneGroups }
}

/** render-origin px; boxes draw over genes, so the topmost hit wins */
export function glyphHitAt(hits: GlyphHit[], x: number, y: number) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i]!
    if (x >= h.x1 && x <= h.x2 && y >= h.y1 && y <= h.y2) {
      return h
    }
  }
  return undefined
}

function laneEndOf(
  lane: Lane,
  { refName, start, end, name }: MultiWayPlacement,
): LaneEnd {
  return {
    assemblyName: lane.assemblyName,
    refName,
    start,
    end,
    name: name ?? assembleLocStringRaw({ refName, start, end }),
  }
}

/** one lane a ribbon joins: where it sits there, and which way it runs */
export interface RibbonSide {
  lane: Lane
  placement: MultiWayPlacement
  orientation: number
}

/**
 * Where a ribbon between `upper` and `lower` sits on each lane's genome: the
 * runs of its group it joins, or its target's own record and mate, the
 * record's side on the anchor where the gutter has it
 */
export function ribbonSides(
  upper: Lane,
  lower: Lane,
  { feature, groupKey }: RibbonTarget,
  pair: RibbonPair | undefined,
): RibbonSide[] {
  if (groupKey !== undefined) {
    const sideOn = (lane: Lane, run: number) => {
      const placed = lane.placements.get(groupKey)
      return placed
        ? [
            {
              lane,
              placement: placed.intervals[run]!,
              orientation: placed.orientations[run]!,
            },
          ]
        : []
    }
    return pair
      ? [...sideOn(upper, pair.upperRun), ...sideOn(lower, pair.lowerRun)]
      : []
  }
  const mate = getMate(feature)
  const own = {
    refName: feature.get('refName'),
    start: feature.get('start'),
    end: feature.get('end'),
  }
  const orientation = feature.get('strand') === -1 ? -1 : 1
  return mate
    ? lower.isAnchor
      ? [
          { lane: upper, placement: mate, orientation },
          { lane: lower, placement: own, orientation: 1 },
        ]
      : [
          { lane: upper, placement: own, orientation: 1 },
          { lane: lower, placement: mate, orientation },
        ]
    : []
}

export function ribbonEnds(sides: readonly RibbonSide[]): LaneEnd[] {
  return sides.map(({ lane, placement }) => laneEndOf(lane, placement))
}
