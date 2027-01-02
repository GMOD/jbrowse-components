// The automatic length floor: which alignments are too short to see and too
// many to draw. A liftOver chain file of two mammals holds tens of thousands of
// them beside a few hundred blocks that span nearly everything (hg38 to mm39:
// 391 of 71,026 alignments span 98% of what all of them do), and each still
// paints a 1 px hairline across the band. A leaf module, so a display and a
// figure's tables resolve the same floor.
import type { PickLane } from './pickOut.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

// An alignment is too short to see where its wider end is below this width. Well
// under a pixel, so that zooming in brings it back long before it has a width to
// show: about 90 bp in a 1 Mb window, 250 kb over a whole mammal. Both ends are
// asked: hg38 chr1:16.59 Mb is 1.5 kb against 1.06 Mb of chimp, a wedge.
const SHORT_PX = 0.1

// The alignments left drawn span at least this share of what all of them span,
// on each genome. A distant pair's alignments are all short (hg38 to danRer11's
// median is 200 bp), and hiding those would empty the band.
const KEPT_SPAN = 0.9

// What to try where the whole floor costs too much span. Frog against human
// passes at a quarter. Past an eighth a floor hides alignments and leaves the
// tangle, so there is none.
const FLOOR_STEPS = [1, 1 / 2, 1 / 4, 1 / 8]

// Hiding fewer than this share clears no tangle and only loses alignments: on
// seven of our figures, most drawing a ribbon per gene pair, it was 3% to 42%.
// The pairs it clears hide 98% or more.
const HIDDEN_SHARE = 0.5

// A picked sequence draws whole where the floor keeps no more than this share of
// its summed alignment length.
const PICK_KEPT = 0.5

// Fewer alignments than this are no tangle, so all of them draw.
const DECLUTTER_MIN_FEATURES = 100

const MAX_BINS = 1 << 18

/** The alignments' spans on one of the two genomes, and its zoom. */
export interface SpansAtZoom {
  starts: ArrayLike<number>
  ends: ArrayLike<number>
  bpPerPx: number
}

export interface AxisSpans extends SpansAtZoom {
  refNameIds: ArrayLike<number>
}

/** What the automatic floor came to for one display. */
export interface ShortFloor {
  // the least on-screen width drawn, 0 for no floor
  px: number
  // how many it hides, and of how many the reader's filter admits
  hidden: number
  total: number
  // the picked sequences it leaves alone
  whole: readonly string[]
}

/** What a display of `n` alignments reports where no floor hides any. */
export function noShortFloor(
  n: number,
  passes: (i: number) => boolean = () => true,
): ShortFloor {
  let total = 0
  for (let i = 0; i < n; i++) {
    if (passes(i)) {
      total++
    }
  }
  return { px: 0, hidden: 0, total, whole: [] }
}

// The span `picks` covers, in bins: a bin inside an alignment counts whole, and
// one holding only ends or short alignments counts their summed length up to
// its own. Within about 2% of the exact union on ten vertebrate and fly pairs
// wherever that is over 95%, with no sort, which took a second at a million.
function spanMeter({ starts, ends, refNameIds }: AxisSpans, binBp: number) {
  const n = starts.length
  const extents: number[] = []
  for (let i = 0; i < n; i++) {
    const ref = refNameIds[i]!
    extents[ref] = Math.max(extents[ref] ?? 0, starts[i]!, ends[i]!)
  }
  const extent = extents.reduce((sum, e) => sum + e, 0)
  const bin = Math.max(binBp, extent / MAX_BINS)
  const firstBin: number[] = []
  let bins = 0
  extents.forEach((e, ref) => {
    firstBin[ref] = bins
    bins += Math.floor(e / bin) + 2
  })
  return (picks: (i: number) => boolean) => {
    const opens = new Int32Array(bins)
    const partial = new Float64Array(bins)
    for (let i = 0; i < n; i++) {
      if (picks(i)) {
        const lo = Math.min(starts[i]!, ends[i]!)
        const hi = Math.max(starts[i]!, ends[i]!)
        const first = Math.floor(lo / bin)
        const last = Math.floor(hi / bin)
        const at = firstBin[refNameIds[i]!]!
        if (first === last) {
          partial[at + first]! += hi - lo
        } else {
          partial[at + first]! += (first + 1) * bin - lo
          partial[at + last]! += hi - last * bin
          opens[at + first + 1]! += 1
          opens[at + last]! -= 1
        }
      }
    }
    let span = 0
    let open = 0
    for (let b = 0; b < bins; b++) {
      open += opens[b]!
      span += open > 0 ? bin : Math.min(partial[b]!, bin)
    }
    return span
  }
}

/**
 * A zoom to the nearest half doubling, which is what the floor is measured at,
 * so a smooth zoom recolors twice per doubling.
 */
export function floorZoom(bpPerPx: number) {
  return 2 ** (Math.round(2 * Math.log2(bpPerPx)) / 2)
}

/** An alignment's on-screen width at its wider end. */
export function widerEndPx(
  [own, mate]: readonly [SpansAtZoom, SpansAtZoom],
  i: number,
) {
  return Math.max(
    Math.abs(own.ends[i]! - own.starts[i]!) / own.bpPerPx,
    Math.abs(mate.ends[i]! - mate.starts[i]!) / mate.bpPerPx,
  )
}

/**
 * The picked sequences `px` would take half or more of, which draw whole
 * instead, and how many alignments under it they hold. A chromosome keeps its
 * long alignments and stays clear; a plastid's are all short. `widthPxOf` is
 * negative for an alignment the reader's filter refuses.
 */
export function wholePicks(
  { names, at }: PickLane,
  n: number,
  lengthOf: (i: number) => number,
  widthPxOf: (i: number) => number,
  px: number,
) {
  const tallies = names.map(name => ({ name, length: 0, kept: 0, short: 0 }))
  for (let i = 0; i < n; i++) {
    const width = widthPxOf(i)
    const tally = width >= 0 ? tallies[at(i)] : undefined
    if (tally) {
      const length = lengthOf(i)
      tally.length += length
      if (width < px) {
        tally.short++
      } else {
        tally.kept += length
      }
    }
  }
  const whole = tallies.filter(t => t.kept <= PICK_KEPT * t.length)
  return {
    names: whole.map(t => t.name),
    short: whole.reduce((sum, t) => sum + t.short, 0),
  }
}

/**
 * The automatic floor over the alignments `passes` admits, given their spans on
 * the two genomes, query first, and each one's `floorZoom`. O(n) per step tried.
 * A pick moves no floor, or picking one chromosome could bring back the short
 * alignments of all the others.
 */
export function shortFloorOf(
  axes: readonly [AxisSpans, AxisSpans],
  passes: (i: number) => boolean = () => true,
  pick?: PickLane,
): ShortFloor {
  const n = axes[0].starts.length
  if (
    n < DECLUTTER_MIN_FEATURES ||
    !axes.every(a => Number.isFinite(a.bpPerPx))
  ) {
    return noShortFloor(n, passes)
  }
  // the reader's refusals take a width no floor admits
  const widths = new Float64Array(n)
  let total = 0
  let narrowest = Infinity
  for (let i = 0; i < n; i++) {
    const width = passes(i) ? widerEndPx(axes, i) : -1
    widths[i] = width
    if (width >= 0) {
      total++
      narrowest = Math.min(narrowest, width)
    }
  }
  const none = { px: 0, hidden: 0, total, whole: [] }
  if (total < DECLUTTER_MIN_FEATURES || narrowest >= SHORT_PX) {
    return none
  }
  const meters = axes.map(a => spanMeter(a, SHORT_PX * a.bpPerPx))
  const needed = meters.map(span => KEPT_SPAN * span(i => widths[i]! >= 0))
  const step = FLOOR_STEPS.find(s =>
    meters.every(
      (span, m) => span(i => widths[i]! >= s * SHORT_PX) >= needed[m]!,
    ),
  )
  if (step === undefined) {
    return none
  }
  const px = step * SHORT_PX
  const short = widths.reduce((c, w) => (w >= 0 && w < px ? c + 1 : c), 0)
  if (short < HIDDEN_SHARE * total) {
    return none
  }
  const { starts, ends } = axes[pick?.onTarget ? 1 : 0]
  const whole = pick
    ? wholePicks(
        pick,
        n,
        i => Math.abs(ends[i]! - starts[i]!),
        i => widths[i]!,
        px,
      )
    : { names: [], short: 0 }
  return { px, hidden: short - whole.short, total, whole: whole.names }
}

/**
 * Whether the floor left fewer ribbons than the band has pixels. That is no
 * tangle, so the thin fade has nothing to do there, and the thin ribbons among
 * them are the rearrangements to see.
 */
export function isUntangled({ hidden, total }: ShortFloor, widthPx: number) {
  return hidden > 0 && total - hidden < widthPx
}

/**
 * The reader's filter plus the automatic floor, the list itself under none.
 * `widerEndPx` is a lane only these views' own floor reads (`FilterExtras`).
 */
export function withShortFloor(
  predicates: FieldPredicate[],
  floorPx: number,
): FieldPredicate[] {
  return floorPx > 0
    ? [...predicates, { field: 'widerEndPx', gte: floorPx }]
    : predicates
}
