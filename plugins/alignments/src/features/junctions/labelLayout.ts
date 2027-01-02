import { measureText } from '@jbrowse/core/util'

import type { JunctionClass } from './junctionClass.ts'

export const JUNCTION_LABEL_FONT_SIZE = 9
export const JUNCTION_LABEL_HALO_WIDTH = 2.5

/**
 * Half the height of a count's digits about its anchor, less than half its line:
 * a chip may stand in the empty part.
 */
export const JUNCTION_DIGIT_HALF_PX = JUNCTION_LABEL_FONT_SIZE * 0.37

const MIN_LABEL_SPAN_PX = 22
const LABEL_PADDING_PX = 6

/** The narrowest arc, in px, a count stands on: its digits and some padding. */
export function junctionLabelSpanPx(count: number) {
  return Math.max(
    MIN_LABEL_SPAN_PX,
    measureText(count, JUNCTION_LABEL_FONT_SIZE) + LABEL_PADDING_PX,
  )
}

/**
 * Room a count needs past its arc's apex in a strip, which clips. An arc over
 * coverage draws its count into the histogram's scalebar margin instead.
 */
export const JUNCTION_APEX_CLEARANCE_PX =
  JUNCTION_LABEL_FONT_SIZE / 2 + JUNCTION_LABEL_HALO_WIDTH / 2

/** A count label where its arc puts it, with that arc's half-span, class and packed ABGR color. */
export interface JunctionCountAnchor {
  key: string
  x: number
  y: number
  count: number
  halfWidth: number
  junctionClass: JunctionClass
  color: number
}

/**
 * A junction's read count as drawn, in canvas px: at its arc's apex, or moved
 * aside to clear another count. `mark`, its arc's packed ABGR color, is set on
 * a count pushed aside and on the count it was pushed off.
 */
export interface JunctionLabel {
  key: string
  x: number
  y: number
  count: number
  width: number
  mark?: number
}

/** Room left between two counts set side by side; counts closer than this overprint. */
export const JUNCTION_LABEL_GAP_PX = JUNCTION_LABEL_FONT_SIZE / 2

/** Room a count leaves at a region edge inside the canvas, where the divider is drawn over it. */
export const JUNCTION_LABEL_DIVIDER_CLEARANCE_PX = JUNCTION_LABEL_HALO_WIDTH

/** How far a count may stand from its anchor, in its own width plus the gap. */
export const JUNCTION_LABEL_REACH = 2.5

/** How close two arcs' apexes and half-spans are when they coincide on screen. */
export const JUNCTION_TWIN_PX = 2

interface Label {
  anchor: JunctionCountAnchor
  width: number
  x: number
}

export interface Span {
  left: number
  right: number
}

/** A box at the canvas's left edge, in canvas px, that no count may cover: a band's chip row. */
export interface Keepout {
  right: number
  top: number
  bottom: number
}

function leftEdge(label: Label, span: Span, keepouts: readonly Keepout[]) {
  const half = JUNCTION_DIGIT_HALF_PX
  return keepouts.reduce(
    (edge, k) =>
      label.anchor.y + half > k.top && label.anchor.y - half < k.bottom
        ? Math.max(edge, k.right)
        : edge,
    span.left,
  )
}

function levelsMeet(a: Label, b: Label) {
  return Math.abs(a.anchor.y - b.anchor.y) < JUNCTION_LABEL_FONT_SIZE
}

function arcsMeet(a: JunctionCountAnchor, b: JunctionCountAnchor) {
  return (
    Math.abs(a.x - b.x) <= JUNCTION_TWIN_PX &&
    Math.abs(a.halfWidth - b.halfWidth) <= JUNCTION_TWIN_PX
  )
}

function coincide(a: Label, b: Label) {
  return (
    a.anchor.color === b.anchor.color &&
    a.anchor.junctionClass === b.anchor.junctionClass &&
    levelsMeet(a, b) &&
    arcsMeet(a.anchor, b.anchor)
  )
}

function byAnchor(a: Label, b: Label) {
  return (
    a.anchor.x - b.anchor.x ||
    a.anchor.y - b.anchor.y ||
    a.anchor.key.localeCompare(b.anchor.key)
  )
}

function withoutTwins(labels: Label[]) {
  const keptByCell = new Map<number, Label[]>()
  for (const label of [...labels].sort(
    (a, b) => b.anchor.count - a.anchor.count || byAnchor(a, b),
  )) {
    const cell = Math.floor(label.anchor.x / JUNCTION_TWIN_PX)
    if (
      ![cell - 1, cell, cell + 1].some(c =>
        keptByCell.get(c)?.some(k => coincide(k, label)),
      )
    ) {
      keptByCell.set(cell, [...(keptByCell.get(cell) ?? []), label])
    }
  }
  return [...keptByCell.values()].flat().sort(byAnchor)
}

function fits(label: Label, span: Span, keepouts: readonly Keepout[]) {
  return (
    label.x >= leftEdge(label, span, keepouts) + label.width / 2 &&
    Math.abs(label.x - label.anchor.x) <=
      JUNCTION_LABEL_REACH * (label.width + JUNCTION_LABEL_GAP_PX)
  )
}

function pack(
  labels: Label[],
  side: 1 | -1,
  span: Span,
  keepouts: readonly Keepout[],
  pairs: [Label, Label][],
) {
  const lead = (l: Label) => side * l.x + l.width / 2
  const set: Label[] = []
  for (const label of labels) {
    const edge = side === 1 ? leftEdge(label, span, keepouts) : span.right
    label.x = side * Math.max(side * label.x, side * edge + label.width / 2)
    const blockers = set
      .filter(
        q =>
          levelsMeet(q, label) &&
          lead(q) + JUNCTION_LABEL_GAP_PX > side * label.x - label.width / 2,
      )
      .sort((p, q) => lead(p) - lead(q))
    for (const q of blockers) {
      if (
        Math.abs(q.x - label.x) <
        (q.width + label.width) / 2 + JUNCTION_LABEL_GAP_PX
      ) {
        label.x =
          q.x + side * ((q.width + label.width) / 2 + JUNCTION_LABEL_GAP_PX)
        pairs.push([q, label])
      }
    }
    if (fits(label, span, keepouts)) {
      set.push(label)
    }
  }
  return set
}

export function spansOf(
  canvasWidth: number,
  regions: readonly { leftPx?: number; rightPx?: number }[],
): Span[] {
  const spans = regions.flatMap(({ leftPx = -Infinity, rightPx = Infinity }) =>
    rightPx > 0 && leftPx < canvasWidth
      ? [
          {
            left: leftPx > 0 ? leftPx + JUNCTION_LABEL_DIVIDER_CLEARANCE_PX : 0,
            right:
              rightPx < canvasWidth
                ? rightPx - JUNCTION_LABEL_DIVIDER_CLEARANCE_PX
                : canvasWidth,
          },
        ]
      : [],
  )
  return spans.length > 0 ? spans : [{ left: 0, right: canvasWidth }]
}

function distanceTo(span: Span, x: number) {
  return Math.max(span.left - x, x - span.right, 0)
}

export function nearestSpan(spans: readonly Span[], x: number) {
  return spans.reduce((best, span) =>
    distanceTo(span, x) < distanceTo(best, x) ? span : best,
  )
}

/**
 * Sets apart count labels that would overprint, two counts on one level
 * closer than `JUNCTION_LABEL_GAP_PX` counting as overprinting. Each count
 * keeps to the displayed region its anchor is nearest, inside the canvas, off
 * the dividers and right of any `keepouts` box its level meets. Of counts on one level in one color and class whose arcs'
 * apexes and half-spans lie within `JUNCTION_TWIN_PX` of each other, only the
 * heaviest shows. Going left to right by anchor, a count is pushed right just
 * clear of the counts before it on its level; one right-to-left pass then
 * pulls back what ran past its region's right edge, pushing left what it
 * meets. A count that would end farther from its anchor than
 * `JUNCTION_LABEL_REACH` allows, or outside its region, is dropped. A count
 * pushed aside that shows, and the count it was pushed off, carry `mark`.
 */
export function layOutJunctionCounts(
  anchors: readonly JunctionCountAnchor[],
  canvasWidth: number,
  regions: readonly { leftPx?: number; rightPx?: number }[] = [],
  keepouts: readonly Keepout[] = [],
): JunctionLabel[] {
  const spans = spansOf(canvasWidth, regions)
  const bySpan = spans.map((): Label[] => [])
  for (const anchor of anchors) {
    bySpan[spans.indexOf(nearestSpan(spans, anchor.x))]!.push({
      anchor,
      width: measureText(anchor.count, JUNCTION_LABEL_FONT_SIZE),
      x: anchor.x,
    })
  }
  const pairs: [Label, Label][] = []
  const shown = new Set(
    spans.flatMap((span, i) =>
      pack(
        pack(withoutTwins(bySpan[i]!), 1, span, keepouts, pairs).sort(
          (a, b) => b.x - a.x,
        ),
        -1,
        span,
        keepouts,
        pairs,
      ),
    ),
  )
  const marked = new Set(pairs.filter(([, moved]) => shown.has(moved)).flat())
  return [...shown].sort(byAnchor).map(label => {
    const { key, y, count, color } = label.anchor
    const { width } = label
    return marked.has(label)
      ? { key, x: label.x, y, count, width, mark: color }
      : { key, x: label.x, y, count, width }
  })
}
