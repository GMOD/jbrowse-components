import { parseFiniteNumber } from '@jbrowse/add-track-core'
import { isBreakend } from '@jbrowse/core/util/svAlt'

import { TANDEM_REPEAT, runsBp, tandemAlleles } from './tandemRepeatRuns.ts'

import type { Feature } from '@jbrowse/core/util'

// The bases an insertion ALT states in its SVLEN, paired by ALT index.
function statedInsertionBp(
  info: Record<string, unknown> | undefined,
  altIndex: number,
) {
  const svlen = Array.isArray(info?.SVLEN) ? info.SVLEN : undefined
  const len = parseFiniteNumber(svlen?.[altIndex])
  return len ? Math.abs(len) : undefined
}

// What each ALT measures in bp, 0 for one the reference span already says.
//
// An insertion's own SVLEN wins wherever the record states it, over the ALT
// string as much as over the span: it is the caller's answer, and a caller's
// sequence can run a base past it. Without one, a sequence ALT measures
// itself, the padding base REF shares included.
//
// `<DEL>`, `<DUP>` and `<INV>` are resolved into the span by `vcfRecordEnd` and fall
// through to it. `<INS>` consumes no reference, so `vcfRecordEnd` pins it at 1 bp and
// only SVLEN says how long it is. Breakend ALTs are mate notation rather than
// sequence (`G]chr17:198982]` is not 15 bp), and `isBreakend` is the predicate
// `svClassOfAlt` and `getSOTerm` use. A `<CNV:TR>` allele is its runs summed,
// since VCF 4.5 makes its SVLEN the reference allele's length.
function altLengths(feature: Feature, span: number) {
  const alt = (feature.get('ALT') as string[] | undefined) ?? []
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  const tandem = alt.includes(TANDEM_REPEAT)
    ? tandemAlleles(alt, info)
    : undefined
  return alt.map((a, i) => {
    const runs = tandem?.[i]
    return runs
      ? runsBp(runs)
      : a.startsWith('<INS')
        ? span + (statedInsertionBp(info, i) ?? 0)
        : a.startsWith('<') || isBreakend(a)
          ? 0
          : a.length > span
            ? span + (statedInsertionBp(info, i) ?? a.length - span)
            : a.length
  })
}

// Longest allele a record describes, in bp: the reference span, or an ALT
// longer than it. `end - start` alone is 1 for every insertion however large,
// so a length filter written on the span keeps SNPs and drops the insertions.
export function getAlleleLength(feature: Feature) {
  const span = feature.get('end') - feature.get('start')
  return Math.max(span, ...altLengths(feature, span))
}

const NO_INSERTIONS: readonly number[] = []

// Bases each ALT inserts, i.e. what it carries beyond the reference it
// replaces, empty where none inserts any: a SNP or a deletion, whose length the
// cell's own reference width already draws. The "Insertion" tooltip row reports
// it.
export function getInsertedBp(feature: Feature) {
  const span = feature.get('end') - feature.get('start')
  const inserted = altLengths(feature, span).map(len => Math.max(0, len - span))
  return inserted.some(bp => bp > 0) ? inserted : NO_INSERTIONS
}

const NO_LENGTHS: readonly (number | undefined)[] = []

/**
 * The length each allele of a multiallelic record states, reference first:
 * `INFO/ALEN`, which `minigraph --call` writes beside symbolic `<X:n>` alleles
 * that carry no length of their own. Empty where the record states none, and
 * for a biallelic record, whose key names no allele; an allele stated `.` has
 * none.
 */
export function getStatedAlleleLengths(feature: Feature, altCount: number) {
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  const alen = altCount > 1 ? info?.ALEN : undefined
  return Array.isArray(alen) && alen.length === altCount + 1
    ? alen.map(parseFiniteNumber)
    : NO_LENGTHS
}
