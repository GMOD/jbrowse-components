import { measureText } from '@jbrowse/core/util'

import { JUNCTION_LABEL_FONT_SIZE } from './computeOverlay.ts'

import type { JunctionKind } from './junctionClass.ts'

/** A count label where its arc puts it, with that arc's kind and packed ABGR color. */
export interface JunctionCountAnchor {
  key: string
  x: number
  y: number
  count: number
  kind: JunctionKind
  color: number
}

/**
 * A count label as drawn. `mark`, its arc's packed ABGR color, is set only on
 * a label moved aside to clear another.
 */
export interface PlacedJunctionCount {
  key: string
  x: number
  y: number
  count: number
  mark?: number
}

/** Room left between two counts set side by side. */
export const JUNCTION_LABEL_GAP_PX = JUNCTION_LABEL_FONT_SIZE / 2

interface Label {
  anchor: JunctionCountAnchor
  width: number
}

/**
 * Labels set apart together, in anchor order: `packed` where each was pushed
 * clear of the ones before it on its level, `xs` where each is drawn.
 */
interface Run {
  labels: Label[]
  packed: number[]
  xs: number[]
  left: number
  right: number
}

function levelsMeet(a: Label, b: Label) {
  return Math.abs(a.anchor.y - b.anchor.y) < JUNCTION_LABEL_FONT_SIZE
}

function overprints(a: Label, ax: number, b: Label, bx: number) {
  return levelsMeet(a, b) && Math.abs(ax - bx) < (a.width + b.width) / 2
}

function runsOverprint(a: Run, b: Run) {
  return (
    a.left < b.right &&
    b.left < a.right &&
    a.labels.some((p, i) =>
      b.labels.some((q, j) => overprints(p, a.xs[i]!, q, b.xs[j]!)),
    )
  )
}

function clearance(a: Label, b: Label) {
  return (a.width + b.width) / 2 + JUNCTION_LABEL_GAP_PX
}

// The x that holds label `i` clear of its neighbours on one side, scanning out
// from it. The scan stops once a label on its level has been seen at or above
// it and one at or below: those are already held clear of every farther label
// they meet, so no farther label can bind.
function clearOf(
  labels: Label[],
  xs: number[],
  i: number,
  step: 1 | -1,
  start: number,
) {
  const label = labels[i]!
  const y = label.anchor.y
  let bound = start
  let low = Infinity
  let high = -Infinity
  for (
    let j = i + step;
    j >= 0 && j < labels.length && (low > y || high < y);
    j += step
  ) {
    const other = labels[j]!
    if (levelsMeet(other, label)) {
      const clear = xs[j]! - step * clearance(other, label)
      bound = step === 1 ? Math.min(bound, clear) : Math.max(bound, clear)
      low = Math.min(low, other.anchor.y)
      high = Math.max(high, other.anchor.y)
    }
  }
  return bound
}

function pushRight(labels: Label[], xs: number[], i: number, floor: number) {
  xs[i] = clearOf(labels, xs, i, -1, Math.max(xs[i]!, floor))
}

function pushLeft(labels: Label[], xs: number[], i: number, ceiling: number) {
  xs[i] = clearOf(labels, xs, i, 1, Math.min(xs[i]!, ceiling))
}

function settled(labels: Label[], packed: number[], canvasWidth: number): Run {
  let centring = 0
  for (let i = 0; i < labels.length; i++) {
    centring += labels[i]!.anchor.x - packed[i]!
  }
  centring /= labels.length
  const xs = packed.map(x => x + centring)
  let left = Infinity
  let right = -Infinity
  for (let i = 0; i < labels.length; i++) {
    left = Math.min(left, xs[i]! - labels[i]!.width / 2)
    right = Math.max(right, xs[i]! + labels[i]!.width / 2)
  }
  if (left < 0 || right > canvasWidth) {
    for (let i = labels.length - 1; i >= 0; i--) {
      pushLeft(labels, xs, i, canvasWidth - labels[i]!.width / 2)
    }
    left = Infinity
    right = -Infinity
    for (let i = 0; i < labels.length; i++) {
      pushRight(labels, xs, i, labels[i]!.width / 2)
      left = Math.min(left, xs[i]! - labels[i]!.width / 2)
      right = Math.max(right, xs[i]! + labels[i]!.width / 2)
    }
  }
  return { labels, packed, xs, left, right }
}

function byAnchorX(a: Label, b: Label) {
  return a.anchor.x - b.anchor.x || a.anchor.y - b.anchor.y
}

function merged(a: Run, b: Run, canvasWidth: number) {
  const labels = [...a.labels, ...b.labels].sort(byAnchorX)
  const packed = labels.map(label => label.anchor.x)
  for (let i = 0; i < labels.length; i++) {
    pushRight(labels, packed, i, -Infinity)
  }
  return settled(labels, packed, canvasWidth)
}

function appended(run: Run, label: Label, canvasWidth: number) {
  const labels = [...run.labels, label]
  const packed = [...run.packed, label.anchor.x]
  pushRight(labels, packed, labels.length - 1, -Infinity)
  return settled(labels, packed, canvasWidth)
}

function lone(label: Label): Run {
  const { x } = label.anchor
  return {
    labels: [label],
    packed: [x],
    xs: [x],
    left: x - label.width / 2,
    right: x + label.width / 2,
  }
}

function withoutHiddenTwins(labels: Label[]) {
  const kept: Label[] = []
  for (const label of [...labels].sort(
    (a, b) => b.anchor.count - a.anchor.count,
  )) {
    if (
      !kept.some(
        k =>
          k.anchor.color === label.anchor.color &&
          k.anchor.kind === label.anchor.kind &&
          overprints(k, k.anchor.x, label, label.anchor.x),
      )
    ) {
      kept.push(label)
    }
  }
  return kept.sort(byAnchorX)
}

/**
 * Separates count labels that would overprint, and nothing else. A lighter
 * count overprinting a heavier one of its arc's color and kind is dropped, its
 * arc lying under that one. Going left to right by anchor, a label that
 * overprints a placed run of labels joins it: each label of the run in anchor
 * order is pushed right just clear of the ones before it on its level, the
 * run is shifted back to centre on where its labels wanted to be and pulled
 * in from the canvas edges just as far as they need, and it is checked again
 * against the runs already placed, taking in any it now overprints. A label
 * that overprints nothing stands at its anchor, and the labels come back in
 * the order given.
 */
export function layOutJunctionCounts(
  anchors: readonly JunctionCountAnchor[],
  canvasWidth: number,
): PlacedJunctionCount[] {
  let runs: Run[] = []
  for (const label of withoutHiddenTwins(
    anchors.map(anchor => ({
      anchor,
      width: measureText(anchor.count, JUNCTION_LABEL_FONT_SIZE),
    })),
  )) {
    const single = lone(label)
    let hit = runs.find(r => runsOverprint(r, single))
    let run = hit ? appended(hit, label, canvasWidth) : single
    while (hit) {
      const absorbed = hit
      runs = runs.filter(r => r !== absorbed)
      hit = runs.find(r => runsOverprint(r, run))
      if (hit) {
        run = merged(hit, run, canvasWidth)
      }
    }
    runs.push(run)
  }
  const placed = new Map<JunctionCountAnchor, { x: number; moved: boolean }>()
  for (const run of runs) {
    run.labels.forEach((label, i) => {
      placed.set(label.anchor, { x: run.xs[i]!, moved: run.labels.length > 1 })
    })
  }
  return anchors.flatMap(anchor => {
    const spot = placed.get(anchor)
    const { key, y, count, color } = anchor
    return spot === undefined
      ? []
      : spot.moved
        ? [{ key, x: spot.x, y, count, mark: color }]
        : [{ key, x: spot.x, y, count }]
  })
}
