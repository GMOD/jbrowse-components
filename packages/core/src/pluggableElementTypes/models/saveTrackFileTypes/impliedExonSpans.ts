import { isGeneLikeType, isGeneRowType } from '../../../util/featureTypes.ts'
import {
  getSubfeatures,
  isCDS,
  isExon,
  transcribedSpans,
} from '../../../util/transcriptGeometry.ts'
import { isTransSpliced } from '../../../util/translateTranscript.ts'

import type { Span } from '../../../util/mergeSpans.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * The exons of a transcript whose file names its CDS and UTRs and no exons, as
 * BED12 does, empty for anything else. A gene holding CDS rows itself is not
 * one, since its bounds may hold introns only its transcripts name, and a
 * trans-spliced transcript's rows are not in its order.
 */
export function impliedExonSpans(feature: Feature): Span[] {
  const type = feature.get('type')
  const subs = getSubfeatures(feature)
  return isGeneLikeType(type) &&
    !isGeneRowType(type) &&
    subs.some(isCDS) &&
    !subs.some(isExon) &&
    !isTransSpliced(feature)
    ? transcribedSpans(feature)
    : []
}
