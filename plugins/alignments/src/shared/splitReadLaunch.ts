import {
  connectionEndpointBps,
  readLeadingBodyDir,
  readTrailingBodyDir,
} from '@jbrowse/cigar-utils'
import { SimpleFeature } from '@jbrowse/core/util'
import { junctionFlipsPanel } from '@jbrowse/sv-core'

import type { AlignedSegment } from './splitAlignment.ts'
import type { PanelStop } from '@jbrowse/sv-core'

/**
 * A split read as a breakpoint split view launch: its first two segments as
 * the read-plus-mate feature the launcher frames, the shape
 * `buildPairedEndMateFeature` gives a mate, with each end's kept side as its
 * `mateDirection` since the read enters its second segment by the leading
 * edge, which no BEDPE-style strand states; and each junction's two ends as
 * stops in read order, the edge the read leaves one segment by and the edge
 * it enters the next by, which the launcher folds into a panel per locus.
 */
export function splitReadLaunch(
  id: string,
  name: string | undefined,
  segments: AlignedSegment[],
) {
  const end = (suffix: string, s: AlignedSegment, mateDirection: number) => ({
    uniqueId: `${id}-${suffix}`,
    refName: s.refName,
    start: s.start,
    end: s.end,
    strand: s.strand,
    mateDirection,
  })
  const first = segments[0]!
  const second = segments[1]!
  return {
    feature: new SimpleFeature({
      ...end('split', first, readTrailingBodyDir(first.strand)),
      name,
      mate: end('split-mate', second, readLeadingBodyDir(second.strand)),
    }),
    stops: segments.slice(0, -1).flatMap((s1, i): PanelStop[] => {
      const s2 = segments[i + 1]!
      const { bp1, bp2 } = connectionEndpointBps({
        s1: s1.strand,
        start1: s1.start,
        end1: s1.end,
        s2: s2.strand,
        start2: s2.start,
        end2: s2.end,
        isSplit: true,
      })
      return [
        { refName: s1.refName, pos: bp1 },
        {
          refName: s2.refName,
          pos: bp2,
          flip: junctionFlipsPanel(
            readTrailingBodyDir(s1.strand),
            readLeadingBodyDir(s2.strand),
          ),
        },
      ]
    }),
  }
}
