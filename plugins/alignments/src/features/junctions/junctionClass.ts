import { formatBandLocation } from '@jbrowse/alignments-core'
import { toLocale } from '@jbrowse/core/util'

import type { ArcSplitCategory } from '../arcs/arcSplitCategory.ts'
import type { JunctionClass, JunctionSource } from './junctionVocabulary.ts'

export { JUNCTION_CLASSES, JUNCTION_SOURCES } from './junctionVocabulary.ts'
export type { JunctionClass, JunctionSource } from './junctionVocabulary.ts'

/** The split classes a junction arc draws: those spanning reference. */
// A join through pieces out of view is no junction, so the band has no class
// for it.
export type JunctionSplitClass = Exclude<
  ArcSplitCategory,
  'splitInsertion' | 'splitThroughHidden'
>

export const SPLIT_JUNCTION_CLASSES = [
  'splitForward',
  'splitBack',
  'splitInvLL',
  'splitInvRR',
] as const satisfies readonly JunctionSplitClass[]

/**
 * What made a junction, in `junctionSplitClass` code order: a CIGAR `N`, a
 * split read of each class within one reference, a CIGAR `D` of
 * `SV_INDEL_MIN_BP` or more, or a split read joining two references.
 */
export const JUNCTION_KINDS = [
  'splice',
  ...SPLIT_JUNCTION_CLASSES,
  'gapDeletion',
  'splitInterchrom',
] as const

export type JunctionKind = (typeof JUNCTION_KINDS)[number]

export const GAP_DELETION_CODE = JUNCTION_KINDS.indexOf('gapDeletion')

export const SPLIT_INTERCHROM_CODE = JUNCTION_KINDS.indexOf('splitInterchrom')

export function junctionKindOf(code: number) {
  return JUNCTION_KINDS[code] ?? 'splice'
}

/** A split class's `junctionSplitClass` code. */
export function splitClassCode(split: JunctionSplitClass) {
  return JUNCTION_KINDS.indexOf(split)
}

/** A split junction's class within one reference, undefined for any other. */
export function splitClassOf(kind: JunctionKind) {
  return kind === 'splice' ||
    kind === 'gapDeletion' ||
    kind === 'splitInterchrom'
    ? undefined
    : kind
}

/** The read-arc category whose color a junction paints, undefined for a splice. */
export function junctionColorClass(kind: JunctionKind) {
  return kind === 'gapDeletion'
    ? 'splitForward'
    : kind === 'splitInterchrom'
      ? 'interchrom'
      : splitClassOf(kind)
}

const CLASS_OF_KIND: Record<JunctionKind, JunctionClass> = {
  splice: 'splice',
  splitForward: 'deletion',
  splitBack: 'duplication',
  splitInvLL: 'inversion',
  splitInvRR: 'inversion',
  gapDeletion: 'deletion',
  splitInterchrom: 'translocation',
}

/** A junction's `junction.class`. */
export function junctionClass(kind: JunctionKind) {
  return CLASS_OF_KIND[kind]
}

/** A junction's `junction.source`: one record's gap, or a join across records. */
export function junctionSource(kind: JunctionKind): JunctionSource {
  return kind === 'splice' || kind === 'gapDeletion' ? 'gap' : 'split'
}

const FEET_OUTWARD = [-1, 1] as const
const FEET_INWARD = [1, -1] as const
const FEET_LEFT = [-1, -1] as const
const FEET_RIGHT = [1, 1] as const
const NO_FEET = [0, 0] as const

/**
 * The way each of a junction's breakend feet runs along the genome, its
 * start's then its end's, over the arm the junction keeps, as its kind
 * within one reference names it: outward for a deletion-type, inward for a
 * duplication-type, both left or both right for an inversion. A splice and a
 * gap deletion, whose orientation is never in doubt, draw none, as 0, and so
 * does a join between references, whose feet its reads carry instead.
 */
export function kindFootDirections(kind: JunctionKind) {
  return kind === 'splitForward'
    ? FEET_OUTWARD
    : kind === 'splitBack'
      ? FEET_INWARD
      : kind === 'splitInvLL'
        ? FEET_LEFT
        : kind === 'splitInvRR'
          ? FEET_RIGHT
          : NO_FEET
}

/**
 * The 0-based base a breakend names, the last one its arm keeps, as a VCF BND
 * does: a foot running back sits at its piece's exclusive end.
 */
export function breakendBase(bp: number, foot: number) {
  return foot === -1 ? bp - 1 : bp
}

/** What the tooltip, feature widget and junction key call a split junction. */
export const SPLIT_JUNCTION_NAMES: Record<JunctionSplitClass, string> = {
  splitForward: 'Split junction (deletion-type)',
  splitBack: 'Split junction (duplication-type)',
  splitInvLL: 'Split junction (inversion, LL-type)',
  splitInvRR: 'Split junction (inversion, RR-type)',
}

export const SPLICE_JUNCTION_NAME = 'Splice junction'

export const GAP_DELETION_NAME = 'Deletion (gapped reads)'

export const GAP_AND_SPLIT_DELETION_NAME = 'Deletion (gapped and split reads)'

export const INTERCHROM_JUNCTION_NAME = 'Split junction (inter-chromosomal)'

export function junctionName(kind: Exclude<JunctionKind, 'splice'>) {
  return kind === 'gapDeletion'
    ? GAP_DELETION_NAME
    : kind === 'splitInterchrom'
      ? INTERCHROM_JUNCTION_NAME
      : SPLIT_JUNCTION_NAMES[kind]
}

interface JunctionEvidence {
  kind: JunctionKind
  refName: string
  start: number
  endRefName: string
  end: number
  feet: readonly [number, number]
  count: number
  mapq0: readonly [number, number]
  readGap: { bp: number; reads: number } | undefined
}

/**
 * The reads whose piece at each end of a junction is at MAPQ 0, so that end
 * may lie elsewhere, named by its breakend. A gap inside one record has one
 * placement, stated once, and a fold-back whose breakends share a base one row
 * for both.
 */
export function mapq0Rows(j: JunctionEvidence) {
  const of = (n: number) => `${toLocale(n)} of ${toLocale(j.count)} reads`
  const [atStart, atEnd] = j.mapq0
  if (
    atStart > 0 &&
    atEnd > 0 &&
    j.refName === j.endRefName &&
    breakendBase(j.start, j.feet[0]) === breakendBase(j.end, j.feet[1])
  ) {
    return [
      {
        label: `MAPQ 0 at ${formatBandLocation(j.refName, breakendBase(j.start, j.feet[0]))}`,
        value: `one piece ${of(atStart)}, the other ${of(atEnd)}`,
      },
    ]
  }
  return j.kind === 'gapDeletion'
    ? atStart > 0
      ? [{ label: 'MAPQ 0', value: of(atStart) }]
      : []
    : [
        { refName: j.refName, bp: j.start, foot: j.feet[0], n: atStart },
        { refName: j.endRefName, bp: j.end, foot: j.feet[1], n: atEnd },
      ]
        .filter(end => end.n > 0)
        .map(({ refName, bp, foot, n }) => ({
          label: `MAPQ 0 at ${formatBandLocation(refName, breakendBase(bp, foot))}`,
          value: of(n),
        }))
}

/**
 * The read bases a split junction's reads hold between their two pieces, or
 * align in both, where the reads agree: one read's gap among several that
 * each say another is no measure of the junction.
 */
export function readGapRow({ count, readGap }: JunctionEvidence) {
  if (!readGap || (readGap.reads === 1 && count > 1)) {
    return undefined
  }
  const { bp, reads } = readGap
  const bases = `${toLocale(Math.abs(bp))} bp`
  return {
    label:
      bp < 0
        ? 'Read bases aligned in both pieces'
        : 'Read bases between the two pieces',
    value:
      reads < count
        ? `${bases} (${toLocale(reads)} of ${toLocale(count)} reads)`
        : bases,
  }
}

export function junctionCountLabel(kind: JunctionKind) {
  return kind === 'gapDeletion'
    ? 'Reads with exactly this gap'
    : 'Reads supporting junction'
}
