import { CIGAR_H } from '@jbrowse/cigar-utils'

import { getTag, getTagAlt } from './getTagAlt.ts'

import type { TaggedFeature } from './getTagAlt.ts'

function seqLength(feature: TaggedFeature) {
  const len = feature.get('seq_length')
  return typeof len === 'number'
    ? len
    : (feature.get('seq') as string | undefined)?.length
}

const isHardClip = (op: number | undefined) =>
  op !== undefined && (op & 0xf) === CIGAR_H

// The packed CIGAR first: BAM stores it, and builds the string an op at a time.
// A hard clip is always the outermost op.
function isHardClipped(feature: TaggedFeature) {
  const ops = feature.get('NUMERIC_CIGAR') as ArrayLike<number> | undefined
  return ops
    ? isHardClip(ops[0]) || isHardClip(ops[ops.length - 1])
    : /^\d+H|H$/.test((feature.get('CIGAR') as string | undefined) ?? '')
}

/**
 * #api
 * The read's MM tag, or undefined when its deltas count bases other than SEQ's,
 * so that every position it would place is wrong. Per SAMtags, MN is the
 * sequence length MM was written for, and a hard clip or trim since leaves it
 * different from SEQ's. A read with no MN is taken at its word unless it is
 * hard-clipped: `minimap2 -y` copies the whole read's MM onto a hard-clipped
 * supplementary record.
 */
export function getModTag(feature: TaggedFeature) {
  const mm = getTagAlt(feature, 'MM', 'Mm') as string | undefined
  if (!mm) {
    return undefined
  }
  const mn = getTag(feature, 'MN')
  const describesSeq =
    mn === undefined
      ? !isHardClipped(feature)
      : Number(mn) === seqLength(feature)
  return describesSeq ? mm : undefined
}
