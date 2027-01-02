import { revlist } from '../../util/revlist.ts'
import { revcom } from '../../util/seqUtils.ts'
import SimpleFeature from '../../util/simpleFeature.ts'
import {
  codingRows,
  featureType,
  getSubfeatures,
  isCDS,
  transcribedSpans,
} from '../../util/transcriptGeometry.ts'
import { isCoding } from './featureTypeUtil.ts'
import { displayStrand } from './util.ts'

import type { SimpleFeatureSerialized } from '../../util/index.ts'
import type { Feat, SeqState } from './types.ts'

function getItemId(feat: Feat) {
  return `${feat.start}-${feat.end}`
}

export function filterSuccessiveElementsWithSameStartAndEndCoord(list: Feat[]) {
  return list.filter(
    (item, pos, ary) => !pos || getItemId(item) !== getItemId(ary[pos - 1]!),
  )
}

/**
 * A feature's coding blocks, a GTF's stop codon included, and the exonic ones it
 * transcribes, both relative to its start. A feature that is itself coding and holds no rows of either is
 * one block of both, whatever products it is cut into: those nest and overlap.
 */
function codingAndExonicBlocks(feature: SimpleFeatureSerialized) {
  const { start, end } = feature
  const transcript = new SimpleFeature(feature)
  const relative = (blocks: Feat[]) =>
    blocks.map(b => ({ ...b, start: b.start - start, end: b.end - start }))
  // GenBank's join of a peptide's pieces is read as those, each of its own type
  const coding =
    isCoding(feature) && !isCDS(transcript)
      ? getSubfeatures(transcript).filter(
          f => featureType(f) === featureType(transcript),
        )
      : codingRows(transcript)
  const rows = filterSuccessiveElementsWithSameStartAndEndCoord(
    coding
      .map(row => ({
        start: row.get('start'),
        end: row.get('end'),
        phase: row.get('phase') ?? 0,
      }))
      .filter(row => row.start < row.end)
      .sort((a, b) => a.start - b.start),
  )
  const cds =
    rows.length === 0 && isCoding(feature)
      ? [{ start, end, phase: transcript.get('phase') }]
      : rows
  // Gencode v36's NCList track repeated exon rows
  const exons = filterSuccessiveElementsWithSameStartAndEndCoord(
    transcribedSpans(transcript)
      .map(([start, end]) => ({ start, end }))
      .sort((a, b) => a.start - b.start),
  )
  return {
    cds: relative(cds),
    exons: relative(exons.length > 0 ? exons : cds),
  }
}

function handleReverseStrand(sequence: SeqState, cds: Feat[], exons: Feat[]) {
  const { seq, upstream = '', downstream = '' } = sequence
  return {
    seq: revcom(seq),
    upstream: revcom(downstream),
    downstream: revcom(upstream),
    cds: revlist(cds, seq.length),
    exons: revlist(exons, seq.length),
  }
}

export function getSequenceData({
  feature,
  sequence,
  revcomp,
}: {
  feature: SimpleFeatureSerialized
  sequence: SeqState
  revcomp: boolean
}) {
  const { cds, exons } = codingAndExonicBlocks(feature)
  return displayStrand(feature, revcomp) === -1
    ? handleReverseStrand(sequence, cds, exons)
    : { ...sequence, cds, exons }
}
