import { SAM_FLAG_SECONDARY, SV_INDEL_MIN_BP } from '@jbrowse/cigar-utils'

import { GAP_DELETION_CODE } from './junctionClass.ts'
import { DINUCLEOTIDE_UNKNOWN, spliceMotifDinucleotides } from './motif.ts'

import type { SplitJunction } from './splitJunctions.ts'
import type { CoverageGap } from '@jbrowse/alignments-core'

// The reference bases the junction motifs are read from, absent when the
// assembly has no sequence adapter or the fetch was skipped.
export interface JunctionReference {
  sequence: string
  start: number
}

// The fetched region's per-bp coverage depth, from `start`, exact for a base
// inside [start, end): the fetch holds every read with a base there.
export interface JunctionDepths {
  depths: Float32Array
  start: number
  end: number
}

// The deepest of the bases either side of a junction's breakpoints on this
// region's reference that lie in the region, 0 when none does.
function footDepth(
  { depths, start, end }: JunctionDepths,
  breakpoints: readonly number[],
) {
  let max = 0
  for (const pos of breakpoints.flatMap(bp => [bp - 1, bp])) {
    if (pos >= start && pos < end) {
      max = Math.max(max, depths[pos - start] ?? 0)
    }
  }
  return max
}

// One junction per exact (start, end) of a CIGAR `D` of `SV_INDEL_MIN_BP` or
// more, counted per primary or supplementary record.
export function gapDeletionJunctions(
  gaps: readonly (Pick<CoverageGap, 'start' | 'end' | 'type'> & {
    readIndex: number
  })[],
  features: readonly { flags: number }[],
) {
  const byKey = new Map<string, SplitJunction>()
  for (const { type, start, end, readIndex } of gaps) {
    if (
      type === 'deletion' &&
      end - start >= SV_INDEL_MIN_BP &&
      !(features[readIndex]!.flags & SAM_FLAG_SECONDARY)
    ) {
      const key = `${start}:${end}`
      const junction = byKey.get(key)
      if (junction) {
        junction.n++
      } else {
        byKey.set(key, {
          start,
          end,
          splitClass: GAP_DELETION_CODE,
          n: 1,
          partnerRefName: '',
          startFoot: 0,
          endFoot: 0,
        })
      }
    }
  }
  return [...byKey.values()]
}

// Bucket skip-gaps by (start,end) and emit one arc per junction, counting every
// supporting read. The junction Map is keyed by string concat — gap counts are
// typically small, so the string-key cost is negligible vs needing two parallel
// maps.
//
// One arc per *junction*, not per (junction, strand): the arc's geometry in
// `computeOverlay.ts` derives purely from start/end, so a per-strand split drew
// two or three arcs with a byte-identical path `d`. The extra copies were dead —
// stacked on the same pixels, only the last-painted one visible or hoverable —
// while their count labels piled up on one point and the visible arc advertised
// only its own strand's share (a 20-fwd/3-rev/2-untagged junction read as "20"
// on 25 reads). Mixed strands at one junction are ordinary: `getEffectiveStrand`
// returns 0 for any read without an XS/TS/ts tag, so a merged BAM, or minimap2
// emitting `ts` only for recognized motifs, routinely yields tagged and untagged
// reads on the same junction.
//
// The per-strand read tallies and the two motif halves ship RAW: the strand a
// junction is tinted by depends on its motif, and the motif on both ends being
// resolved, and a region holding only one end can settle neither. Both decisions
// are `mergeJunctions`', once every region has contributed what it saw.
//
// Split-read junctions arrive already counted (`computeSplitJunctions`) and
// ship after the skip gaps' with their class in `junctionSplitClass`; they read no
// motif. A join to another reference ships, in the partner lanes beside the
// rest, its index, its partner's refName as the SA tag spells it, which only
// the main thread can name canonically, and its feet; its depth is the one at
// the foot this region holds. Joins are rare, so a spliced region ships three
// empty lanes.
//
// Worker-side compute. SVG-overlay geometry (`projectJunctionArcs`) lives in
// `./computeOverlay.ts`.
export function computeJunctions(
  gaps: CoverageGap[],
  reference?: JunctionReference,
  splitJunctions?: readonly SplitJunction[],
  depths?: JunctionDepths,
) {
  const junctions = new Map<
    string,
    { start: number; end: number; fwd: number; rev: number; total: number }
  >()

  for (const gap of gaps) {
    if (gap.type !== 'skip') {
      continue
    }
    const key = `${gap.start}:${gap.end}`
    let j = junctions.get(key)
    if (!j) {
      j = { start: gap.start, end: gap.end, fwd: 0, rev: 0, total: 0 }
      junctions.set(key, j)
    }
    // gap.strand is the transcript strand from getEffectiveStrand: +1/-1 when a
    // strand tag (XS/TS/ts) was present, 0 when the read carried none (e.g.
    // default STAR output without --outSAMstrandField).
    if (gap.strand === 1) {
      j.fwd++
    } else if (gap.strand === -1) {
      j.rev++
    }
    j.total++
  }

  const n = junctions.size + (splitJunctions?.length ?? 0)
  const junctionX1 = new Uint32Array(n)
  const junctionX2 = new Uint32Array(n)
  const junctionCounts = new Uint32Array(n)
  const junctionFwd = new Uint32Array(n)
  const junctionRev = new Uint32Array(n)
  const junctionDonors = new Uint8Array(n)
  const junctionAcceptors = new Uint8Array(n)
  const junctionSplitClass = new Uint8Array(n)
  const junctionDepths = new Uint32Array(n)
  const partners = (splitJunctions ?? []).filter(j => j.partnerRefName)
  const junctionPartnerIndices = new Uint32Array(partners.length)
  const junctionPartnerRefNames = partners.map(j => j.partnerRefName)
  const junctionPartnerFeet = new Int8Array(2 * partners.length)
  let p = 0

  let i = 0
  for (const j of junctions.values()) {
    const { donor, acceptor } = reference
      ? spliceMotifDinucleotides(
          j.start,
          j.end,
          reference.sequence,
          reference.start,
        )
      : { donor: DINUCLEOTIDE_UNKNOWN, acceptor: DINUCLEOTIDE_UNKNOWN }
    junctionX1[i] = j.start
    junctionX2[i] = j.end
    junctionCounts[i] = j.total
    junctionFwd[i] = j.fwd
    junctionRev[i] = j.rev
    junctionDonors[i] = donor
    junctionAcceptors[i] = acceptor
    i++
  }
  for (const j of splitJunctions ?? []) {
    junctionX1[i] = j.start
    junctionX2[i] = j.end
    junctionCounts[i] = j.n
    junctionDonors[i] = DINUCLEOTIDE_UNKNOWN
    junctionAcceptors[i] = DINUCLEOTIDE_UNKNOWN
    junctionSplitClass[i] = j.splitClass
    junctionDepths[i] = depths
      ? footDepth(depths, j.partnerRefName ? [j.start] : [j.start, j.end])
      : 0
    if (j.partnerRefName) {
      junctionPartnerIndices[p] = i
      junctionPartnerFeet[2 * p] = j.startFoot
      junctionPartnerFeet[2 * p + 1] = j.endFoot
      p++
    }
    i++
  }

  return {
    junctionX1,
    junctionX2,
    junctionCounts,
    junctionFwd,
    junctionRev,
    junctionDonors,
    junctionAcceptors,
    junctionSplitClass,
    junctionDepths,
    junctionPartnerIndices,
    junctionPartnerRefNames,
    junctionPartnerFeet,
  }
}
