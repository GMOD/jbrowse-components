import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_N,
  CIGAR_RUN,
  CIGAR_X,
} from '@jbrowse/cigar-utils'

import { getMate, getMates, isArrayRecord } from '../syntenyMate.ts'
import { spanBp } from './copyLane.ts'
import { laneIndelsOf } from './layoutMultiWay.ts'

import type { AlignmentOpsById } from './alignmentOps.ts'
import type { RefSpan } from './copyLane.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type { MultiWayGroup } from './layoutMultiWay.ts'
import type { Feature } from '@jbrowse/core/util'

const BINS = 120

/** the anchor's stretches laid end to end and cut into bins */
function anchorAxis(shown: readonly RefSpan[]) {
  const binBp = Math.max(1, spanBp(shown) / BINS)
  let before = 0
  const spans = shown.map(span => {
    const offset = before - span.start
    before += span.end - span.start
    return { ...span, offset }
  })
  return {
    binBp,
    /** each bin a stretch covers part of, and how much of the bin it covers */
    cover(
      refName: string,
      start: number,
      end: number,
      visit: (bin: number, share: number) => void,
    ) {
      for (const span of spans) {
        if (span.refName === refName) {
          let at = Math.max(start, span.start) + span.offset
          const to = Math.min(end, span.end) + span.offset
          for (let bin = Math.floor(at / binBp); at < to; bin++) {
            const stop = bin < BINS - 1 ? Math.min(to, (bin + 1) * binBp) : to
            // rounding can file `at` in the bin that ends on it
            if (stop > at) {
              visit(Math.min(bin, BINS - 1), (stop - at) / binBp)
              at = stop
            }
          }
        }
      }
    },
  }
}

// Each lane a record places: a gene-table row holds every genome's copy, each
// with its orientation, and an alignment one mate on the record's strand
function placedMates(f: Feature) {
  const mate = getMate(f)
  return (
    getMates(f) ??
    (mate === undefined ? [] : [{ ...mate, orientation: f.get('strand') }])
  )
}

/**
 * A lane's structure against `shown`, the stretches of the anchor on screen, in
 * bins: how much of each bin it aligns to forward, then reversed, then how much
 * sequence it carries there that the anchor lacks, in bins' worth, so an
 * insertion weighs what a deletion of its length does, up to a window's worth.
 * A stretch aligned twice counts once: weighing each copy put lanes that share
 * less sequence together. A bin aligned reversed differs from a forward one
 * in two bands, so it weighs twice a deleted bin. The sequence between pieces is
 * the lane header's gap reading (`laneIndelsOf`) on the strand holding most bp
 * of each contig, which need not be the strand the lane is drawn on; an array
 * record pairs no copy, so it aligns nothing and only bounds gaps. A gene covers
 * its own bins, so lanes holding the same of the anchor's genes profile
 * alike. `groups` are the features', as `groupFeatures` groups them, and `canon`
 * spells their anchor refNames as `shown` does
 */
export function laneProfiles(
  features: readonly Feature[],
  groups: MultiWayGroup[],
  opsById: AlignmentOpsById,
  {
    shown,
    canon = refName => refName,
    assemblyGaps = [],
  }: {
    shown: readonly RefSpan[]
    canon?: (refName: string) => string
    assemblyGaps?: readonly AssemblyGap[]
  },
) {
  const axis = anchorAxis(shown)
  const insert = (
    profile: Float64Array,
    refName: string,
    bp: number,
    laneBp: number,
  ) => {
    axis.cover(refName, bp, bp + 1, (bin, share) => {
      profile[2 * BINS + bin]! += laneBp * share
    })
  }
  const profiles = new Map<string, Float64Array>()
  const contigs = new Map<
    string,
    { lane: string; refName: string; strandBp: number }
  >()
  for (const f of features) {
    for (const mate of placedMates(f)) {
      const lane = mate.assemblyName
      const profile = profiles.get(lane) ?? new Float64Array(3 * BINS)
      profiles.set(lane, profile)
      if (!isArrayRecord(f)) {
        const reversed = mate.orientation === -1
        const contigKey = `${lane}\t${mate.refName}`
        const contig = contigs.get(contigKey) ?? {
          lane,
          refName: mate.refName,
          strandBp: 0,
        }
        contig.strandBp += (reversed ? -1 : 1) * (mate.end - mate.start)
        contigs.set(contigKey, contig)
        const refName = canon(f.get('refName'))
        const band = reversed ? BINS : 0
        const cover = (from: number, to: number) => {
          axis.cover(refName, from, to, (bin, share) => {
            profile[band + bin]! += share
          })
        }
        const ops = opsById.get(f.id())
        let bp: number = f.get('start')
        if (!ops) {
          cover(bp, f.get('end'))
        } else {
          for (let k = 0; k < ops.length; k++) {
            const len = ops[k]! >>> 4
            const op = ops[k]! & 0xf
            if (op === CIGAR_RUN) {
              k++
              cover(bp, bp + len)
              bp += len
            } else if (op === CIGAR_M || op === CIGAR_EQ || op === CIGAR_X) {
              cover(bp, bp + len)
              bp += len
            } else if (op === CIGAR_D || op === CIGAR_N) {
              bp += len
            } else if (op === CIGAR_I) {
              insert(profile, refName, bp, len)
            }
          }
        }
      }
    }
  }
  const { changes } = laneIndelsOf(groups, assemblyGaps)
  for (const { lane, refName, strandBp } of contigs.values()) {
    const profile = profiles.get(lane)!
    for (const change of changes(lane, refName, strandBp < 0)) {
      if (change.kind !== 'inversion' && change.laneBp > 0) {
        const { refName, start } = change.anchor
        insert(profile, canon(refName), start, change.laneBp)
      }
    }
  }
  for (const profile of profiles.values()) {
    for (let i = 0; i < profile.length; i++) {
      profile[i] = Math.min(i < 2 * BINS ? 1 : BINS, profile[i]!)
    }
  }
  return profiles
}

// Reading `b`'s forward and reversed bands either way round, so a contig
// assembled against the anchor's direction sits with its collinear peers
function distance(a: Float64Array, b: Float64Array) {
  let same = 0
  let swapped = 0
  for (let i = 0; i < BINS; i++) {
    same += Math.abs(a[i]! - b[i]!) + Math.abs(a[BINS + i]! - b[BINS + i]!)
    swapped += Math.abs(a[i]! - b[BINS + i]!) + Math.abs(a[BINS + i]! - b[i]!)
  }
  let inserted = 0
  for (let i = 2 * BINS; i < 3 * BINS; i++) {
    inserted += Math.abs(a[i]! - b[i]!)
  }
  return Math.min(same, swapped) + inserted
}

const ANCHOR = new Float64Array(3 * BINS).fill(1, 0, BINS)

/**
 * What the last lane leaves unjoined, in bins: all it holds. Free, it would draw
 * the fullest lane to the foot and put an empty one between two others. An
 * insertion counts a tenth less there, so of two orders that join as much the
 * one with it at the foot wins, where it opens a hole once and not twice
 */
function footOf(profile: Float64Array) {
  return profile.reduce((n, v, i) => n + (i < 2 * BINS ? v : 0.9 * v), 0)
}

/**
 * What a stack of `order` leaves unjoined, in bins: the distance from the anchor
 * to the first lane, from each lane to the next, and `footOf` the last. A lane
 * with no profile here is passed over
 */
export function chainLength(
  profiles: ReadonlyMap<string, Float64Array>,
  order: readonly string[],
) {
  let above: Float64Array = ANCHOR
  let length = 0
  for (const name of order) {
    const profile = profiles.get(name)
    if (profile) {
      length += distance(above, profile)
      above = profile
    }
  }
  return length + footOf(above)
}

/**
 * The lanes `leads` accepts chained so each sits beside the most alike one
 * left, starting from the lane most like the anchor itself, then improved by
 * reversing stretches of the chain while that shortens it: a ribbon joins
 * adjacent lanes only, so the order that matters is the chain's. Each other
 * lane then goes in where it lengthens the chain least, moving none of them, so
 * a stack that draws the leading lanes gets a chain of its own, and one that
 * grows by a lane keeps the rows it has
 */
export function structureOrder(
  profiles: ReadonlyMap<string, Float64Array>,
  leads: (name: string) => boolean = () => true,
) {
  const names = [...profiles.keys()]
  const vectors = [...profiles.values()]
  const toAnchor = vectors.map(v => distance(v, ANCHOR))
  const foot = vectors.map(footOf)
  const d = vectors.map(() => new Float64Array(vectors.length))
  for (let i = 0; i < vectors.length; i++) {
    for (let j = i + 1; j < vectors.length; j++) {
      const ij = distance(vectors[i]!, vectors[j]!)
      d[i]![j] = ij
      d[j]![i] = ij
    }
  }
  // the gutter between two lanes, `above` undefined under the anchor and
  // `below` undefined past the last lane
  const gutter = (above: number | undefined, below: number | undefined) =>
    below === undefined
      ? above === undefined
        ? 0
        : foot[above]!
      : above === undefined
        ? toAnchor[below]!
        : d[above]![below]!
  const { yes: lead = [], no: rest = [] } = Object.groupBy(names.keys(), i =>
    leads(names[i]!) ? 'yes' : 'no',
  )
  const chain: number[] = []
  const left = new Set(lead)
  while (left.size > 0) {
    const from = chain.at(-1)
    let next: number | undefined
    for (const i of left) {
      if (next === undefined || gutter(from, i) < gutter(from, next)) {
        next = i
      }
    }
    chain.push(next!)
    left.delete(next!)
  }
  for (let improved = true, pass = 0; improved && pass < 50; pass++) {
    improved = false
    for (let i = 0; i < chain.length - 1; i++) {
      for (let j = i + 1; j < chain.length; j++) {
        const above = chain[i - 1]
        const below = chain[j + 1]
        const before = gutter(above, chain[i]) + gutter(chain[j], below)
        const after = gutter(above, chain[j]) + gutter(chain[i], below)
        if (after + 1e-9 < before) {
          for (let lo = i, hi = j; lo < hi; lo++, hi--) {
            const swap = chain[lo]!
            chain[lo] = chain[hi]!
            chain[hi] = swap
          }
          improved = true
        }
      }
    }
  }
  for (const lane of rest) {
    let at = 0
    let least = Infinity
    for (let i = 0; i <= chain.length; i++) {
      const above = chain[i - 1]
      const below = chain[i]
      const added =
        gutter(above, lane) + gutter(lane, below) - gutter(above, below)
      if (added <= least) {
        least = added
        at = i
      }
    }
    chain.splice(at, 0, lane)
  }
  return chain.map(i => names[i]!)
}
