import { upperBound } from '@jbrowse/core/util/binarySearch'
import { mergeSpans } from '@jbrowse/core/util/mergeSpans'

import { MIN_RECT_WIDTH_PX } from './components/sharedRendererConstants.ts'
import { outranks } from './labelReservation.ts'
import { isPlacedRow } from './rowPlacement.ts'

import type { Span } from '@jbrowse/core/util/mergeSpans'

// These take the structural subset they read rather than the packer's
// geometry type, so the pack depends on this file and not the reverse.
interface DensityBox {
  densityFade: boolean
  startBp: number
  endBp: number
  gene?: boolean
}

// Gates on the box's own unsnapped width against the MIN_RECT_WIDTH_PX the
// shader widens a sub-pixel mark to.
export function isSubPixelFade(
  ext: { densityFade: boolean; startBp: number; endBp: number },
  bpPerPx: number,
) {
  return (
    ext.densityFade && (ext.endBp - ext.startBp) / bpPerPx < MIN_RECT_WIDTH_PX
  )
}

// Exactly MIN_RECT_WIDTH_PX, not twice it: rect.slang's `* 2.0` is the
// clip-space conversion, and doubling here made every sub-pixel mark measure
// 2px wider than it paints. A degenerate interbase span centers on its
// coordinate like the shader's `isPoint` branch, so a VCF insertion abutting
// a solid feature reads as touching it. Not `rectSpanPx` itself: that twin
// snaps to whole screen pixels, and these coordinates are absolute-genomic
// px.
export function renderedSpanPx(
  ext: { startBp: number; endBp: number },
  bpPerPx: number,
): [number, number] {
  const startPx = ext.startBp / bpPerPx
  if (ext.endBp === ext.startBp) {
    const halfPx = MIN_RECT_WIDTH_PX / 2
    return [startPx - halfPx, startPx + halfPx]
  }
  return [startPx, Math.max(ext.endBp / bpPerPx, startPx + MIN_RECT_WIDTH_PX)]
}

// Prefixed with a character no feature id can contain, and never written to
// `layoutMap`.
export const PILE_RESERVATION_ID = '\u0000pile@'

export function pileHeightPx(
  packed: ReadonlyMap<string, { height: number }>,
  collapsedFeatureIds: ReadonlySet<string>,
) {
  let tallest = 0
  for (const id of collapsedFeatureIds) {
    tallest = Math.max(tallest, packed.get(id)?.height ?? 0)
  }
  return tallest
}

interface PaintedMark {
  id: string
  startPx: number
  endPx: number
}

// Rows are pile depth, so 25 rows is ~500px in normal mode, past any default
// track height; ADR-037 carries the measurements.
const DENSITY_COLLAPSE_DEPTH = 25

// A fitted track naming genes folds at this depth below `thinned`: the slot
// sets the height there, and a pile 25 deep is past it. On RefSeq All, 10 left BRCA1
// unnamed at 80 px; 3 named more at CFTR but is the bar ADR-037 rejected for
// flipping on pans. ADR-037 carries the numbers.
export const FIT_DENSITY_COLLAPSE_DEPTH = 6

// Per mark, not per connected run of overlapping boxes: a run chains through
// every mark within a clamped box of its neighbour, and one hotspot dragged
// 600 SNVs across a whole view onto row 0.
function deeplyPiledIds(
  candidates: PaintedMark[],
  minDepth: number,
): ReadonlySet<string> {
  const piled = new Set<string>()
  addDeeplyPiledIds(candidates, piled, minDepth)
  return piled
}

// Ends sort before starts at equal px, so half-open spans that merely touch
// neither share a point nor join a run.
function pileupEvents(marks: PaintedMark[]) {
  const events = marks.flatMap(mark => [
    { px: mark.startPx, delta: 1, id: mark.id },
    { px: mark.endPx, delta: -1, id: mark.id },
  ])
  events.sort((a, b) => a.px - b.px || a.delta - b.delta)
  return events
}

// 3, because 2 cannot tell co-located from adjacent: `renderedSpanPx` widens
// every sub-pixel mark to MIN_RECT_WIDTH_PX, so two abutting annotations
// always overlap once clamped. ADR-037 carries the measurements.
const PILEUP_FADE_DEPTH = 3

// Per row, off the committed layout: occlusion is per row, and two marks on
// different rows are both visible however close their columns. Only sub-pixel
// boxes are candidates, so a wide feature stays opaque.
export function pileupFadeIds(
  features: ReadonlyMap<string, DensityBox>,
  layoutMap: ReadonlyMap<string, number>,
  bpPerPx: number,
): ReadonlySet<string> {
  const byRow = new Map<number, PaintedMark[]>()
  for (const [id, top] of layoutMap) {
    const geom = features.get(id)
    if (!geom || !isPlacedRow(top) || !isSubPixelFade(geom, bpPerPx)) {
      continue
    }
    const [startPx, endPx] = renderedSpanPx(geom, bpPerPx)
    let row = byRow.get(top)
    if (!row) {
      row = []
      byRow.set(top, row)
    }
    row.push({ id, startPx, endPx })
  }

  const fade = new Set<string>()
  for (const marks of byRow.values()) {
    addDeeplyPiledIds(marks, fade, PILEUP_FADE_DEPTH)
  }
  return fade
}

// Once `depth` reaches the threshold every open mark is under a pile that
// deep, so all of them fade and leave the set.
function addDeeplyPiledIds(
  marks: PaintedMark[],
  piled: Set<string>,
  minDepth: number,
) {
  const open = new Set<string>()
  let depth = 0
  for (const { delta, id } of pileupEvents(marks)) {
    if (delta === -1) {
      depth--
      open.delete(id)
      continue
    }
    depth++
    open.add(id)
    if (depth >= minDepth) {
      for (const openId of open) {
        piled.add(openId)
      }
      open.clear()
    }
  }
}

// A pile holding a named mark, placed as one box: its leader's name drawn under
// it, every member at the box's top.
export interface NamedPile {
  leaderId: string
  memberIds: readonly string[]
  startBp: number
  endBp: number
}

type Member = DensityBox & { id: string }

// The same leader whatever order the members arrive in.
function outranksAsLeader(a: Member, b: Member) {
  return (
    outranks(a, b) ||
    (!outranks(b, a) &&
      (a.startBp < b.startBp || (a.startBp === b.startBp && a.id < b.id)))
  )
}

// A labeled sub-pixel feature in `stackingLabeledIds` stacks so its name
// doesn't overprint; any other folds where its pile reaches the depth bar, and
// a pile with a name that renders keeps one, its leader's. A wide feature
// overlapping an unnamed pile needs no guard here: `bookPileReservations`
// books the pile's span on row 0 first, so the packer stacks it on a row below
// the pile.
export function planDensityCollapse({
  features,
  stackingLabeledIds,
  namedFeatureIds,
  bpPerPx,
  singleRow,
  minDepth = DENSITY_COLLAPSE_DEPTH,
}: {
  features: ReadonlyMap<string, DensityBox>
  stackingLabeledIds: ReadonlySet<string>
  namedFeatureIds: ReadonlySet<string>
  bpPerPx: number
  singleRow: boolean
  minDepth?: number
}) {
  const candidates: PaintedMark[] = []
  if (!singleRow) {
    for (const [id, geom] of features) {
      if (isSubPixelFade(geom, bpPerPx) && !stackingLabeledIds.has(id)) {
        const [startPx, endPx] = renderedSpanPx(geom, bpPerPx)
        candidates.push({ id, startPx, endPx })
      }
    }
  }

  const collapsedFeatureIds = deeplyPiledIds(candidates, minDepth)
  const collapsed = candidates.filter(mark => collapsedFeatureIds.has(mark.id))
  const collapsedSpansPx: Span[] = []
  const pileByMemberId = new Map<string, NamedPile>()
  const spans = mergeSpans(
    collapsed.map(mark => [mark.startPx, mark.endPx] as Span),
  )
  // The spans are ascending and disjoint, so a mark's is the last to start at
  // or before it.
  const spanStarts = spans.map(([startPx]) => startPx)
  const membersBySpan = spans.map((): Member[] => [])
  for (const { id, startPx } of collapsed) {
    const box = features.get(id)
    if (box) {
      membersBySpan[upperBound(spanStarts, startPx) - 1]!.push({ ...box, id })
    }
  }
  for (const [i, span] of spans.entries()) {
    const members = membersBySpan[i]!
    const named = members.filter(m => namedFeatureIds.has(m.id))
    const [first, ...rest] = named
    if (first) {
      const pile: NamedPile = {
        leaderId: rest.reduce(
          (best, m) => (outranksAsLeader(m, best) ? m : best),
          first,
        ).id,
        memberIds: members.map(m => m.id),
        startBp: Math.min(...members.map(m => m.startBp)),
        endBp: Math.max(...members.map(m => m.endBp)),
      }
      for (const m of members) {
        pileByMemberId.set(m.id, pile)
      }
    } else {
      collapsedSpansPx.push(span)
    }
  }
  return { collapsedFeatureIds, collapsedSpansPx, pileByMemberId }
}
