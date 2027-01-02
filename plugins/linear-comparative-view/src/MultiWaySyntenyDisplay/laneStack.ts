import { clamp, mergeIntervals } from '@jbrowse/core/util'

import { isNamedRecord } from '../syntenyMate.ts'
import { inlineNameRise } from './laneHeader.ts'
import { GENE_LABEL_FONT_PX, GENE_LABEL_GAP_PX } from './laneLabels.ts'
import { shownFrame } from './laneMotion.ts'
import {
  frameOpenings,
  frameReachPx,
  frameBpPerPx,
  framePoint,
  frameSegments,
  frameSpan,
  frameSpans,
  groupRunSpansOnRow,
  groupsByLane,
  rowFramesOf,
} from './layoutMultiWay.ts'

import type {
  LaneSegment,
  PlacedGroup,
  MultiWayPlacement,
  RowFrame,
  Span,
} from './layoutMultiWay.ts'
import type { Feature } from '@jbrowse/core/util'

const LABEL_HEIGHT = 12
const MIN_GLYPH_PX = 5
const MAX_GLYPH_PX = 18
export const STRAND_GAP_PX = 2
// two strand rows of a feature track's gene height, normal and compact
const FULL_SPLIT_GLYPH_PX = 2 * 10 + STRAND_GAP_PX
const COMPACT_SPLIT_GLYPH_PX = 2 * 6 + STRAND_GAP_PX
const MIN_SPLIT_GLYPH_PX = 2 * MIN_GLYPH_PX + STRAND_GAP_PX

// the pitch floor: below it the stack scrolls instead of dividing the height
export const MIN_LANE_PITCH = 22

export function geneLabelRowPx(showGeneLabels: boolean) {
  return showGeneLabels ? GENE_LABEL_FONT_PX + 2 * GENE_LABEL_GAP_PX : 0
}

export const DEFAULT_LANE_COUNT = 8

/** the px each lane's row keeps for its names and lane tracks */
export interface LaneRowChrome {
  geneLabelPx?: number
  layerPx?: number
  /** the lane's name stands on its gene row, not on a line above it */
  inlineLaneNames?: boolean
}

/** how far a lane's row reaches above its genes */
function aboveGlyphPx({ layerPx = 0, inlineLaneNames }: LaneRowChrome) {
  return (inlineLaneNames ? 0 : LABEL_HEIGHT) + layerPx
}

export function lanePitchFloor(chrome: LaneRowChrome = {}) {
  return (
    MIN_LANE_PITCH -
    LABEL_HEIGHT +
    aboveGlyphPx(chrome) +
    (chrome.geneLabelPx ?? 0)
  )
}

export function laneContentHeight(
  height: number,
  rowCount: number,
  chrome?: LaneRowChrome,
) {
  return Math.max(height, rowCount * lanePitchFloor(chrome))
}

export const MORE_LANES_NOTICE_PX = 16

export function lanesAtFloor(
  height: number,
  rowCount: number,
  chrome?: LaneRowChrome,
) {
  return rowCount * lanePitchFloor(chrome) > height
}

export function defaultLaneCount(
  height: number,
  laneCount: number,
  chrome?: LaneRowChrome,
) {
  const floor = lanePitchFloor(chrome)
  const room = height - MORE_LANES_NOTICE_PX
  const unscrolled = Math.max(1, Math.floor(room / floor) - 1)
  const readable = Math.floor(room / (2 * floor)) - 1
  return laneCount > DEFAULT_LANE_COUNT &&
    lanesAtFloor(height, laneCount + 1, chrome)
    ? Math.min(
        laneCount,
        Math.max(Math.min(DEFAULT_LANE_COUNT, unscrolled), readable),
      )
    : laneCount
}

export interface LaneBand {
  glyphTop: number
  bandTop: number
  layerTop: number
  bandStart: number
  bandEnd: number
}

export interface LaneGeometry {
  glyphHeight: number
  bandHeight: number
  contentHeight: number
  strandRows: boolean
  rows: LaneBand[]
}

// The bands tile, each lane owning half the gutter either side.
export function laneGeometry(
  height: number,
  rowCount: number,
  chrome: LaneRowChrome & { keyBandPx?: number } = {},
): LaneGeometry {
  const { geneLabelPx = 0, layerPx = 0, keyBandPx = 0 } = chrome
  const contentHeight =
    keyBandPx + laneContentHeight(height - keyBandPx, rowCount, chrome)
  const above = aboveGlyphPx(chrome)
  const share = (contentHeight - keyBandPx) / rowCount - above - geneLabelPx
  const room = share - 6
  const strandRows = room >= MIN_SPLIT_GLYPH_PX
  const glyphHeight = strandRows
    ? share >= 2 * FULL_SPLIT_GLYPH_PX
      ? FULL_SPLIT_GLYPH_PX
      : Math.min(room, COMPACT_SPLIT_GLYPH_PX)
    : clamp(room, MIN_GLYPH_PX, MAX_GLYPH_PX)
  // room for the top lane's name where it stands taller than its genes
  const top =
    keyBandPx +
    above +
    (chrome.inlineLaneNames ? inlineNameRise(glyphHeight) : 0)
  const usable = contentHeight - top - glyphHeight - geneLabelPx - 4
  const glyphTop = (row: number) =>
    top + (rowCount === 1 ? 0 : (row * usable) / (rowCount - 1))
  const bandStart = (row: number) =>
    row === 0
      ? keyBandPx
      : (glyphTop(row - 1) +
          glyphHeight +
          geneLabelPx +
          glyphTop(row) -
          above) /
        2
  return {
    glyphHeight,
    bandHeight: above + glyphHeight + geneLabelPx,
    contentHeight,
    strandRows,
    rows: Array.from({ length: rowCount }, (_, row) => ({
      glyphTop: glyphTop(row),
      bandTop: glyphTop(row) - above,
      layerTop: glyphTop(row) - layerPx,
      bandStart: bandStart(row),
      bandEnd: row + 1 < rowCount ? bandStart(row + 1) : contentHeight,
    })),
  }
}

/**
 * Whether the gutter from `upperRow`'s band to `lowerRow`'s lies within one
 * viewport of the scrolled window, either side
 */
export function gutterNearViewport(
  { rows }: LaneGeometry,
  scrollTop: number,
  viewportPx: number,
) {
  const lo = scrollTop - viewportPx
  const hi = scrollTop + 2 * viewportPx
  return (upperRow: number, lowerRow: number) =>
    rows[upperRow]!.bandStart < hi && rows[lowerRow]!.bandEnd > lo
}

export interface Lane {
  assemblyName: string
  label: string
  isAnchor: boolean
  /** undefined on the anchor lane and on a lane placing nothing visible */
  frame: RowFrame | undefined
  /** keyed by group key, in the groups' anchor-sorted order */
  placements: Map<string, LaneGroup>
  /**
   * a bp interval of this lane in px, in the order its ends are given,
   * clipped, or undefined where it misses
   */
  spanOf: (refName: string, start: number, end: number) => Span | undefined
  /**
   * the px either side of one bp: the edges of the hole open there, and one px
   * twice where none is
   */
  pointOf: (refName: string, bp: number) => Span | undefined
  /**
   * an ascending interval is drawn right to left, most of it where the anchor's
   * regions run both ways; the px of a short one can round to a point
   */
  turned: (refName: string, start: number, end: number) => boolean
  /** `spanOf` of each piece of an ascending interval, cut at every hole */
  spansOf: (refName: string, start: number, end: number) => Span[]
  /**
   * each piece of an ascending interval with its px, cut at every hole and
   * displayed region's end and to the row's span; not clipped to the screen
   */
  segmentsOf: (refName: string, start: number, end: number) => LaneSegment[]
  /**
   * the stretches of the frame's contig the source read for this lane, where
   * its records state them; nothing of the lane draws past them
   */
  read?: readonly Stretch[]
  bpPerPx: number
  /** the canonical refName; compare a BED and a GFF3 spelling through it */
  canon: (refName: string) => string
  /**
   * the extent of the frame's contig in the lane's own assembly, which the
   * baseline stops at; undefined where the session holds no such assembly
   */
  contig?: { start: number; end: number }
  /** px the baseline draws over, a screen either side at most */
  baseline: Span[]
  /** the stretch of a mate lane's contig its baseline draws, in lane bp */
  sequence?: { start: number; end: number }
  /** the lane's other contigs on its row, each with what of it was placed */
  beside?: readonly {
    frame: RowFrame
    sequence: Stretch
    read: readonly Stretch[] | undefined
  }[]
  glyphTop: number
  bandTop: number
  layerTop: number
  bandStart: number
  bandEnd: number
  /** two gene rows when set; -1 while a flip is short of halfway */
  strandRows?: 1 | -1
  /**
   * the stretch `rows.spans` sets this row to, its refName canonical: all the
   * row draws, and the region and length its header states
   */
  span?: { refName: string; start: number; end: number }
}

interface LaneGroup {
  group: PlacedGroup
  spans: Span[]
  /** per span, the run's strand against the anchor, which px order hides */
  orientations: number[]
  /** per span, the unclipped bp interval of the lane's own sequence */
  intervals: MultiWayPlacement[]
  features: Feature[]
}

export interface LaneStack {
  lanes: Lane[]
  glyphHeight: number
  bandHeight: number
}

export interface BuildLanesOpts {
  /** every lane in the order it draws, the anchor at `anchorRow` */
  assemblyNames: string[]
  groups: readonly PlacedGroup[]
  /** px, off the view's own `bpToPx` */
  anchorSpans: Map<string, Span>
  rowFrames: Map<string, RowFrame | undefined>
  axisSpanOf: (refName: string, start: number, end: number) => Span | undefined
  axisSegmentsOf: (refName: string, start: number, end: number) => LaneSegment[]
  /** unset, no anchor region is drawn right to left */
  axisTurned?: (refName: string, start: number, end: number) => boolean
  anchorRegionSpans: Span[]
  anchorBpPerPx: number
  /** takes a canonical refName */
  contigOf: (
    assemblyName: string,
    refName: string,
  ) => { start: number; end: number } | undefined
  refNameAliasOf: (
    assemblyName: string,
  ) => ((refName: string) => string) | undefined
  /**
   * whether the lane's assembly is loaded, so a contig `contigOf` misses
   * does not exist; a spanned row then draws no line there
   */
  contigsKnown?: (assemblyName: string) => boolean
  width: number
  /** `laneGeometry` over every lane, the anchor's included */
  geometry: LaneGeometry
  anchorRow?: number
  pastHalfway?: ReadonlySet<string>
  labelOf?: (assemblyName: string) => string
  /** the anchor's `rows.spans` stretch, its refName as the layout spells it */
  anchorSpan?: { refName: string; start: number; end: number }
}

/** px a lane's baseline and the anchor's rule draw over, a screen either side */
export function stackReach(width: number): Span {
  return [-width, 2 * width]
}

function clipSpan([a, b]: Span, [lo, hi]: Span): Span[] {
  const left = Math.max(Math.min(a, b), lo)
  const right = Math.min(Math.max(a, b), hi)
  return left < right ? [[left, right]] : []
}

const WHOLE = { start: Number.NEGATIVE_INFINITY, end: Number.POSITIVE_INFINITY }

interface Stretch {
  start: number
  end: number
}

/** the stretches of a lane's contig its records say the source read */
function readStretches(
  groups: readonly PlacedGroup[],
  lane: string,
  refName: string,
) {
  const read: Stretch[] = []
  for (const { feature, mates } of groups) {
    const start: unknown = feature.get('readStart')
    const end: unknown = feature.get('readEnd')
    if (
      typeof start === 'number' &&
      typeof end === 'number' &&
      (mates.get(lane) ?? []).some(p => p.refName === refName)
    ) {
      read.push({ start, end })
    }
  }
  return read.length > 0 ? mergeIntervals(read, 0) : undefined
}

/** an alignment lane's records state its sequence over what they place */
function sequenceExtent(
  contig: { start: number; end: number } | undefined,
  groups: readonly PlacedGroup[],
  lane: string,
  refName: string,
) {
  let start = Number.POSITIVE_INFINITY
  let end = Number.NEGATIVE_INFINITY
  let aligned = false
  for (const { feature, mates } of groups) {
    for (const p of mates.get(lane) ?? []) {
      if (p.refName === refName) {
        aligned ||= !isNamedRecord(feature)
        start = Math.min(start, p.start, p.end)
        end = Math.max(end, p.start, p.end)
      }
    }
  }
  return aligned
    ? end > start
      ? { start, end }
      : undefined
    : (contig ?? WHOLE)
}

/**
 * a spanned row's line: its span cut to its contig, the span alone where the
 * contig's extent is not known yet, nothing where its loaded assembly lacks it
 */
function spannedSequence(
  span: { start: number; end: number },
  contig: { start: number; end: number } | undefined,
  known: boolean,
) {
  if (!contig) {
    return known ? undefined : span
  }
  const start = Math.max(span.start, contig.start)
  const end = Math.min(span.end, contig.end)
  return end > start ? { start, end } : undefined
}

/** the px a lane draws in: its frame's reach, or the stack's */
export function laneClip(frame: RowFrame | undefined, width: number): Span {
  return frame ? frameReachPx(frame, width) : stackReach(width)
}

/** the px a lane's contigs draw in, end to end */
export function laneReachPx(frame: RowFrame | undefined, width: number): Span {
  return rowFramesOf(frame).reduce<Span>(
    ([lo, hi], f) => {
      const [a, b] = laneClip(f, width)
      return [Math.min(lo, a), Math.max(hi, b)]
    },
    laneClip(frame, width),
  )
}

// blank between the pieces either side of a gap in a lane's assembly, at least
const ASSEMBLY_GAP_PX = 4

/**
 * `frameSegments` as a lane's line draws them: each stops short of a gap in
 * the lane's assembly, so two pieces the anchor puts side by side never draw
 * as joined
 */
export function lineSegments(
  frame: RowFrame,
  start: number,
  end: number,
  width: number,
): LaneSegment[] {
  const gaps = frameOpenings(frame).filter(({ to }) => to !== undefined)
  // a caller cutting to the screen rounds to a whole bp
  const shortBy = (side: 'at' | 'to', bp: number) => {
    const gap = gaps.find(g => Math.abs(g[side]! - bp) <= 1)
    return gap
      ? Math.max(0, ASSEMBLY_GAP_PX - gap.bp / frameBpPerPx(frame, width)) / 2
      : 0
  }
  const toRight = frame.flipped ? -1 : 1
  return frameSegments(frame, start, end, width).map(segment => {
    const [from, to] = segment.px
    const x1 = from + toRight * shortBy('to', segment.start)
    const x2 = to - toRight * shortBy('at', segment.end)
    return { ...segment, px: (x2 - x1) * toRight > 0 ? [x1, x2] : [x1, x1] }
  })
}

export function buildLanes({
  assemblyNames,
  groups,
  anchorSpans,
  rowFrames,
  axisSpanOf,
  axisSegmentsOf,
  axisTurned = () => false,
  anchorRegionSpans,
  anchorBpPerPx,
  contigOf,
  refNameAliasOf,
  contigsKnown = () => false,
  width,
  geometry: { glyphHeight, bandHeight, strandRows, rows },
  anchorRow = 0,
  pastHalfway = new Set(),
  labelOf = assemblyName => assemblyName,
  anchorSpan,
}: BuildLanesOpts): LaneStack {
  const reach = stackReach(width)
  const byLane = groupsByLane(groups)
  return {
    glyphHeight,
    bandHeight,
    lanes: assemblyNames.map((assemblyName, row) => {
      const isAnchor = row === anchorRow
      const frame = isAnchor ? undefined : rowFrames.get(assemblyName)
      const own = isAnchor ? groups : (byLane.get(assemblyName) ?? [])
      const alias = refNameAliasOf(assemblyName)
      const canonical = new Map<string, string>()
      const canon = (refName: string) => {
        let name = canonical.get(refName)
        if (name === undefined) {
          name = alias?.(refName) ?? refName
          canonical.set(refName, name)
        }
        return name
      }
      const frameRefName = frame && canon(frame.refName)
      const frames = rowFramesOf(frame)
      const frameOn = (refName: string) => {
        const name = canon(refName)
        return name === frameRefName
          ? frame
          : frames.find(f => canon(f.refName) === name)
      }
      const contig =
        frameRefName === undefined
          ? undefined
          : contigOf(assemblyName, frameRefName)

      const placements = new Map<string, LaneGroup>()
      for (const group of own) {
        const anchorSpan = anchorSpans.get(group.key)
        const runs = isAnchor
          ? anchorSpan && group.anchor
            ? [
                {
                  span: anchorSpan,
                  orientation: 1,
                  interval: group.anchor,
                  feature: group.feature,
                },
              ]
            : []
          : frames.flatMap(f =>
              groupRunSpansOnRow(group, assemblyName, f, width, canon),
            )
        if (runs.length) {
          placements.set(group.key, {
            group,
            spans: runs.map(run => run.span),
            orientations: runs.map(run => run.orientation),
            intervals: runs.map(run => run.interval),
            features: runs.map(run => run.feature),
          })
        }
      }

      // a spanned row's line is its span, whatever its records place, cut
      // to its contig's extent, and none on a contig its loaded assembly lacks
      const sequence =
        frame && !isAnchor
          ? frame.span
            ? spannedSequence(frame.span, contig, contigsKnown(assemblyName))
            : sequenceExtent(contig, own, assemblyName, frame.refName)
          : undefined
      const read =
        frame && !isAnchor && !frame.span
          ? readStretches(own, assemblyName, frame.refName)
          : undefined
      const beside = frames.slice(1).flatMap(f => {
        const extent = sequenceExtent(undefined, own, assemblyName, f.refName)
        return extent
          ? [
              {
                frame: f,
                sequence: extent,
                read: readStretches(own, assemblyName, f.refName),
              },
            ]
          : []
      })
      const lineOf = (f: RowFrame, stretches: readonly Stretch[]) =>
        stretches.flatMap(({ start, end }) =>
          lineSegments(f, start, end, width).flatMap(({ px }) =>
            clipSpan(px, laneClip(f, width)),
          ),
        )
      const segmentsOf = isAnchor
        ? (refName: string, start: number, end: number) =>
            axisSegmentsOf(canon(refName), start, end)
        : (refName: string, start: number, end: number) => {
            const f = frameOn(refName)
            return f ? frameSegments(f, start, end, width) : []
          }
      const spansOf = isAnchor
        ? (refName: string, start: number, end: number) =>
            segmentsOf(refName, start, end).map(({ px }) => px)
        : (refName: string, start: number, end: number) => {
            const f = frameOn(refName)
            return f ? frameSpans(f, start, end, width) : []
          }
      const span = isAnchor
        ? anchorSpan
        : frame?.span && frameRefName !== undefined
          ? { refName: frameRefName, ...frame.span }
          : undefined
      return {
        assemblyName,
        label: labelOf(assemblyName),
        isAnchor,
        frame,
        ...(span ? { span } : {}),
        placements,
        canon,
        spanOf: isAnchor
          ? (refName: string, start: number, end: number) =>
              axisSpanOf(canon(refName), start, end)
          : (refName: string, start: number, end: number) => {
              const f = frameOn(refName)
              return f && frameSpan(f, start, end, width)
            },
        pointOf: isAnchor
          ? (refName: string, bp: number) => axisSpanOf(canon(refName), bp, bp)
          : (refName: string, bp: number) => {
              const f = frameOn(refName)
              return f && framePoint(f, bp, width)
            },
        turned: isAnchor
          ? (refName: string, start: number, end: number) =>
              axisTurned(canon(refName), start, end)
          : (refName: string) => !!frameOn(refName)?.flipped,
        spansOf,
        segmentsOf,
        ...(read ? { read } : {}),
        bpPerPx: isAnchor
          ? anchorBpPerPx
          : frame
            ? frameBpPerPx(frame, width)
            : Infinity,
        contig,
        baseline: isAnchor
          ? anchorRegionSpans.flatMap(span => clipSpan(span, reach))
          : frame
            ? [
                ...lineOf(frame, read ?? (sequence ? [sequence] : [])),
                ...beside.flatMap(b => lineOf(b.frame, b.read ?? [b.sequence])),
              ]
            : [laneClip(frame, width)],
        ...(sequence ? { sequence } : {}),
        ...(beside.length > 0 ? { beside } : {}),
        strandRows: !strandRows
          ? undefined
          : frame &&
              shownFrame(frame, pastHalfway.has(assemblyName)).flipped !==
                frame.flipped
            ? -1
            : 1,
        ...rows[row]!,
      }
    }),
  }
}
