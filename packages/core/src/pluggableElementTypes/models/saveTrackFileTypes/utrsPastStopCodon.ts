import { subtractSpans } from '../../../util/mergeSpans.ts'
import SimpleFeature from '../../../util/simpleFeature.ts'
import { isStopCodon, isUTR, spanOf } from '../../../util/transcriptGeometry.ts'

import type { Feature } from '@jbrowse/core/util'

/**
 * A coding transcript's children with the stop codon cut out of the UTR rows,
 * where GENCODE's GTF counts it: GFF3 and GenBank count it in the CDS.
 */
export function utrsPastStopCodon(subs: Feature[]) {
  const stops = subs.filter(isStopCodon).map(spanOf)
  return subs.flatMap(sub =>
    isUTR(sub) && stops.length > 0
      ? subtractSpans([spanOf(sub)], stops).map(
          ([start, end]) => new SimpleFeature({ ...sub.toJSON(), start, end }),
        )
      : [sub],
  )
}
