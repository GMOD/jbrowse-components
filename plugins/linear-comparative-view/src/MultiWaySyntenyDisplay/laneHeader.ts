import {
  assembleLocString,
  getBpDisplayStr,
  getBpRangeDisplayStr,
} from '@jbrowse/core/util'

import { laneOf } from './copyLane.ts'
import {
  SPLIT_AT_GAP_BP,
  frameBpPerPx,
  frameOpenings,
  laneBpOfOpened,
  rowFramesOf,
} from './layoutMultiWay.ts'

import type { Lane } from './laneStack.ts'
import type { LaneBlock, LaneChange, LaneRepeat } from './layoutMultiWay.ts'

export const LABEL_FONT_SIZE = 10
export const LABEL_BASELINE_OFFSET = 3
export const INLINE_CHIP_OPACITY = 0.85
export const INLINE_CHIP_PAD_PX = 3
export const LANE_COLOR_SWATCH_PX = LABEL_FONT_SIZE
export const LANE_COLOR_TINT = 0.3
export const HEADER_INSET_PX = 2
export const HEADER_GAP_PX = 4
export const BADGE_PAD_PX = 3

// `row.y` is a baseline; a `line-height: 1` box's baseline sits 0.84 em down
export const LABEL_BASELINE_RATIO = 0.84

export function labelBoxTop(y: number) {
  return y - LABEL_FONT_SIZE * LABEL_BASELINE_RATIO
}

// centred on the gene row, and bottom-aligned on one shorter than the text so
// the name stays clear of the gene names below
function inlineBoxOffset(glyphHeight: number) {
  const slack = glyphHeight - LABEL_FONT_SIZE
  return Math.min(slack / 2, slack + 1)
}

/** px a name on the gene row stands above that row's top */
export function inlineNameRise(glyphHeight: number) {
  return Math.max(0, -inlineBoxOffset(glyphHeight))
}

function inlineBaseline(glyphTop: number, glyphHeight: number) {
  return (
    glyphTop +
    inlineBoxOffset(glyphHeight) +
    LABEL_FONT_SIZE * LABEL_BASELINE_RATIO
  )
}

export interface LaneHeaderRow {
  assemblyName: string
  label: string
  /**
   * the exact stretch of its contig a mate lane shows, `chr9:28,942,282..29,061,086`,
   * a hover on its name where the label writes it short, `chr9:28.94-29.06 Mbp`
   */
  where?: string
  /** the contigs holding more of the window than the lane shows, `· also on chr9` */
  alsoOn?: string
  /** a length beside the label: a spanned row's span, else on the anchor the window's */
  scale: string
  /** the scale the lane is drawn at, as a hover title: on the length where one shows, else on the lane's name */
  scaleTitle?: string
  /** the text baseline, in stack px */
  y: number
  isAnchor: boolean
  inline: boolean
  /** the genome this lane's ribbons are read against, where it is not the lane above */
  against?: string
  /** the deletions, insertions and inversions against the anchor the shown frame meets, or why it has no frame */
  changes?: { text: string; anchor: string }
  strand?: { text: string; title: string }
  /** the stretches the shown frame meets whose copies no ribbon pairs, the largest named and its walks as a hover title */
  repeats?: { text: string; title: string }
  /** the swatch beside the label and its tint: the lane's `rows.colors` entry, else its source's color */
  color?: string
}

const LISTED_CHANGES = 2
// of the contigs beside the lane's first; the header names the rest by number
const LISTED_BESIDE = 2

const MIN_CHANGE_PAD_BP = 1000

function bpText(n: number) {
  const figures = n >= 100_000 ? 3 : 2
  return n >= 1_000_000
    ? `${Number((n / 1_000_000).toPrecision(figures))} Mb`
    : n >= 1000
      ? `${Number((n / 1000).toPrecision(figures))} kb`
      : `${n} bp`
}

/**
 * Why a lane the window shows none of still draws a row: it passes over the
 * whole window, its assembly has a gap of `n` N there, or it is chosen by name
 */
export type Placeless =
  | { kind: 'skip' | 'unaligned' }
  | { kind: 'gap'; n: number }

function placelessText(placeless: Placeless) {
  return placeless.kind === 'gap'
    ? `gap in the assembly (${placeless.n.toLocaleString('en-US')} N)`
    : placeless.kind === 'skip'
      ? 'no step on the reference here'
      : 'no alignment in this window'
}

function changeBp({ anchorBp, laneBp, kind }: LaneChange) {
  return kind === 'inversion' ? anchorBp : Math.max(anchorBp, laneBp)
}

/** the stated changes the lane's shown frame meets, largest first */
export function shownLaneChanges(
  lane: Pick<Lane, 'frame' | 'canon' | 'contig'>,
  stated: readonly LaneChange[],
) {
  const region = laneRegion(lane)
  return region
    ? stated
        .filter(
          ({ at, laneEnd }) => at <= region.end && laneEnd >= region.start,
        )
        .toSorted((a, b) => changeBp(b) - changeBp(a))
    : []
}

export function changeLabel(change: LaneChange) {
  return `${bpText(changeBp(change))} ${change.call ?? change.kind}`
}

/** the anchor a change sits on, padded by half its size either side */
export function changeWindow(change: LaneChange) {
  const { anchor } = change
  const pad = Math.max(Math.round(changeBp(change) / 2), MIN_CHANGE_PAD_BP)
  return {
    refName: anchor.refName,
    start: Math.max(0, anchor.start - pad),
    end: anchor.end + pad,
  }
}

function walkTimes(walks: number) {
  const times = walks >= 10 ? Math.round(walks) : Number(walks.toFixed(1))
  return times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`
}

/**
 * The chip naming a lane's array records the shown frame meets: the one
 * holding the most lane bp, the rest counted, and how often each side walks
 * its sequence as a hover title
 */
export function repeatsChip(
  lane: Pick<Lane, 'frame' | 'canon' | 'contig' | 'label'>,
  stated: readonly LaneRepeat[],
  anchor: string,
) {
  const region = laneRegion(lane)
  const shown = region
    ? stated
        .filter(
          ({ at, laneBp }) => at <= region.end && at + laneBp >= region.start,
        )
        .toSorted((a, b) => b.laneBp - a.laneBp || b.anchorBp - a.anchorBp)
    : []
  const largest = shown[0]
  const more = shown.length - 1
  return largest
    ? {
        text: `${bpText(largest.laneBp)} repeat over ${bpText(largest.anchorBp)}${more ? `, ${more} more` : ''}`,
        title: `This stretch repeats: ${lane.label} passes its sequence about ${walkTimes(largest.laneWalks)} and ${anchor} about ${walkTimes(largest.anchorWalks)}, so no single ribbon is drawn.`,
      }
    : undefined
}

function laneChanges(
  lane: Pick<Lane, 'frame' | 'canon' | 'contig'>,
  stated: readonly LaneChange[],
) {
  const changes = shownLaneChanges(lane, stated)
  const listed = changes.slice(0, LISTED_CHANGES).map(changeLabel)
  const more = changes.length - listed.length
  return listed.length
    ? [...listed, ...(more ? [`${more} more`] : [])].join(', ')
    : undefined
}

export function changesTitle(anchor: string) {
  return `Changes against ${anchor} of ${bpText(SPLIT_AT_GAP_BP)} or more. A blank is no proof of a deletion. Deletions and insertions are listed only where the window holds all that the file has of the lane and nothing in it could undo them.`
}

/**
 * The stretch of its contig a lane shows, a spanned row's inside its span;
 * undefined where it shows none. Clamps to the contig, since a frame reaches as
 * far past either end as the anchor's window does.
 */
export function laneRegion(lane: Pick<Lane, 'frame' | 'canon' | 'contig'>) {
  const { frame, contig } = lane
  if (!frame) {
    return undefined
  }
  const openings = frameOpenings(frame)
  const { start: lo, end: hi } = frame.span ??
    contig ?? { start: 0, end: Infinity }
  const start = Math.max(lo, Math.round(laneBpOfOpened(openings, frame.min)))
  const end = Math.min(hi, Math.round(laneBpOfOpened(openings, frame.max)))
  return frame.span && start >= end
    ? undefined
    : {
        refName: lane.canon(frame.refName),
        start,
        end: Math.max(start + 1, end),
      }
}

export function blockLocString(
  lane: Pick<Lane, 'canon'>,
  refName: string,
  block: LaneBlock,
) {
  return assembleLocString({
    refName: lane.canon(refName),
    start: Math.round(block.start),
    end: Math.round(block.end),
  })
}

function bpPerPxText(bpPerPx: number) {
  const figure =
    bpPerPx >= 100
      ? Math.round(bpPerPx).toLocaleString('en-US')
      : String(Number(bpPerPx.toPrecision(2)))
  return `${figure} bp per pixel`
}

/** the stack's span in bp and the px it is drawn across */
export interface HeaderWindow {
  bp: number
  px: number
  /** the settled window's length as the view's own header writes it */
  length: string
}

function scaleOf(lane: Lane, shown: HeaderWindow) {
  const { frame, span } = lane
  const drawable = shown.bp > 0 && shown.px > 0
  const ruler = bpPerPxText(shown.bp / shown.px)
  // a spanned row states its span's length, whatever the window shows
  if (span) {
    return {
      text: getBpDisplayStr(span.end - span.start),
      title: drawable
        ? `The span of this row, drawn at ${ruler} as every spanned row is.`
        : undefined,
    }
  }
  return lane.isAnchor
    ? drawable
      ? {
          text: shown.length,
          title: `The span of the window, drawn at ${ruler}. Hover another lane's name for the scale it is drawn at.`,
        }
      : { text: '' }
    : {
        text: '',
        title:
          frame && drawable
            ? `Drawn at ${bpPerPxText(frameBpPerPx(frame, shown.px))}; the ruler is ${ruler}.`
            : undefined,
      }
}

function allReversed(lane: Lane) {
  const refNames = new Set(rowFramesOf(lane.frame).map(f => f.refName))
  const orientations = [...lane.placements.values()].flatMap(({ group }) =>
    group.anchor
      ? (group.mates.get(lane.assemblyName) ?? [])
          .filter(p => refNames.has(p.refName))
          .map(p => p.orientation)
      : [],
  )
  return (
    !lane.isAnchor &&
    orientations.length > 0 &&
    orientations.every(orientation => orientation < 0)
  )
}

/** a header's text as the static export draws it, `alsoOn` after the label */
export function headerText({ label, alsoOn }: LaneHeaderRow) {
  return alsoOn ? `${label}  ${alsoOn}` : label
}

export interface LaneHeaderInputs {
  lanes: Lane[]
  shown: HeaderWindow
  anchorWhere: string
  /** the gene row's height where names print on it */
  inlineGlyphHeight?: number
  /** names the anchor on each mate lane that is read against it */
  against?: string
  changesOf?: (assemblyName: string, refName: string) => readonly LaneChange[]
  repeatsOf?: (assemblyName: string, refName: string) => readonly LaneRepeat[]
  placelessOf?: (assemblyName: string) => Placeless | undefined
  colorOf?: (assemblyName: string) => string | undefined
  /** the stretch of a lane's contig matched to the window, which the label names */
  matchedOf?: (lane: Lane) => { start: number; end: number } | undefined
  /** whether `rows.labels` writes a copy lane's own label, which need not name its contig */
  labelWrittenOf?: (assemblyName: string) => boolean
  /** whether a lane is drawn against the anchor's order */
  drawnFlippedOf?: (lane: Lane) => boolean
}

export function laneHeaderRows({
  lanes,
  shown,
  anchorWhere,
  inlineGlyphHeight,
  against,
  changesOf = () => [],
  repeatsOf = () => [],
  placelessOf = () => undefined,
  colorOf = () => undefined,
  matchedOf = () => undefined,
  labelWrittenOf = () => false,
  drawnFlippedOf = () => false,
}: LaneHeaderInputs): LaneHeaderRow[] {
  const inline = inlineGlyphHeight !== undefined
  const anchor = lanes.find(lane => lane.isAnchor)?.label
  const anchorName = anchor ?? 'the anchor'
  // "reversed" is the sequence, "flipped" the drawing. A name on the gene row
  // leaves its chip one word's room, and the hover says the rest
  const strandOf = (lane: Lane) => {
    const reversed = allReversed(lane)
    const flipped = drawnFlippedOf(lane)
    const otherStrand = `Every match in this lane is on the other strand from ${anchorName}.`
    return flipped
      ? {
          text: inline
            ? 'flipped'
            : reversed
              ? `reversed vs ${anchorName}, lane flipped`
              : 'lane flipped',
          title: reversed
            ? `${otherStrand} The lane is also turned around on screen, usually to keep its ribbons straight.`
            : `This lane is turned around on screen, usually to keep its ribbons straight: its coordinates run the other way from ${anchorName}'s.`,
        }
      : reversed
        ? {
            text: inline ? 'reversed' : `reversed vs ${anchorName}`,
            title: otherStrand,
          }
        : undefined
  }
  return lanes.map(lane => {
    const matched = lane.frame && matchedOf(lane)
    const region =
      lane.span ??
      (lane.frame &&
        matched && { refName: lane.canon(lane.frame.refName), ...matched })
    const exact = region && assembleLocString(region)
    // The stretch a mate lane happens to match is written short where that
    // is shorter, its exact coordinates a hover on the name: HPRC's lanes
    // read `HG00128#2 · 1 of 104 alike JBHIKT010000001.1:16,525,835..16,655,641`,
    // a third of every header digits nobody reads across lanes. A spanned
    // row's span is what the row was asked for, and the anchor's is the
    // view's own, so both stay exact
    const range =
      region && !lane.span && !lane.isAnchor
        ? getBpRangeDisplayStr(region.start, region.end)
        : undefined
    // short only where the range reads in Mbp: its exact form is the
    // locstring's own, with `..`
    const loc =
      region && range?.endsWith('Mbp') ? `${region.refName}:${range}` : exact
    const shownRegion =
      region &&
      laneOf(lane.assemblyName).refName !== undefined &&
      !labelWrittenOf(lane.assemblyName)
        ? loc?.slice(region.refName.length + 1)
        : loc
    const beside = (lane.beside ?? []).map(
      ({ frame: { refName }, sequence }) => {
        const start = Math.round(sequence.start)
        const end = Math.round(sequence.end)
        const name = lane.canon(refName)
        const range = getBpRangeDisplayStr(start, end)
        const exact = assembleLocString({ refName: name, start, end })
        return {
          exact,
          short: range.endsWith('Mbp') ? `${name}:${range}` : exact,
        }
      },
    )
    const unlisted = beside.length - LISTED_BESIDE
    const where = lane.span
      ? shownRegion
      : lane.isAnchor
        ? anchorWhere
        : lane.frame &&
          shownRegion &&
          [
            shownRegion,
            ...beside.slice(0, LISTED_BESIDE).map(b => b.short),
            ...(unlisted > 0
              ? [`${unlisted} more contig${unlisted > 1 ? 's' : ''}`]
              : []),
          ].join(', ')
    const more = lane.frame?.alsoOnMore
      ? ` and ${lane.frame.alsoOnMore} more`
      : ''
    const alsoOn = lane.frame?.alsoOn.length
      ? `· also on ${lane.frame.alsoOn.map(ref => lane.canon(ref)).join(', ')}${more}`
      : undefined
    const frame = lane.frame
    const alsoAt = frame?.alsoAt.length
      ? `· also at ${frame.alsoAt.map(block => blockLocString(lane, frame.refName, block)).join(', ')}`
      : undefined
    const placeless =
      frame || lane.isAnchor ? undefined : placelessOf(lane.assemblyName)
    const changes = frame
      ? laneChanges(lane, changesOf(lane.assemblyName, frame.refName))
      : placeless && placelessText(placeless)
    const repeats =
      frame && anchor !== undefined
        ? repeatsChip(lane, repeatsOf(lane.assemblyName, frame.refName), anchor)
        : undefined
    const scale = scaleOf(lane, shown)
    const strand = lane.frame ? strandOf(lane) : undefined
    return {
      assemblyName: lane.assemblyName,
      label: inline
        ? lane.label
        : [lane.label, where, alsoAt].filter(part => !!part).join('  '),
      ...(strand ? { strand } : {}),
      ...((loc !== exact || beside.length > 0) && where
        ? { where: [exact, ...beside.map(b => b.exact)].join(', ') }
        : {}),
      alsoOn: inline ? undefined : alsoOn,
      scale: scale.text,
      scaleTitle: scale.title,
      y: inline
        ? inlineBaseline(lane.glyphTop, inlineGlyphHeight)
        : lane.layerTop - LABEL_BASELINE_OFFSET,
      isAnchor: lane.isAnchor,
      inline,
      against: lane.isAnchor ? undefined : against,
      changes:
        changes && anchor !== undefined ? { text: changes, anchor } : undefined,
      ...(repeats ? { repeats } : {}),
      color: colorOf(lane.assemblyName),
    }
  })
}
