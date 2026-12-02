import { revlist } from '../../util/revlist.ts'
import { revcom } from '../../util/seqUtils.ts'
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

function prepareSubfeatures(feature: SimpleFeatureSerialized) {
  const { start, subfeatures } = feature
  return (
    subfeatures
      ?.toSorted((a, b) => a.start - b.start)
      .map(sub => ({
        ...sub,
        start: sub.start - start,
        end: sub.end - start,
      })) ?? []
  )
}

function processFeatureData(
  children: Feat[],
  feature: SimpleFeatureSerialized,
) {
  // Filter duplicate entries in cds and exon lists. Duplicate entries may be
  // rare but were seen in Gencode v36 track NCList (produces broken protein
  // translations if included)
  const featureType = feature.type?.toLowerCase()
  const ofType = (type: string) =>
    children.filter(sub => sub.type?.toLowerCase() === type)
  // A frameshift polyprotein's CDS carries its reading frames as CDS rows beside
  // its cleavage products; a single-frame one has only the products.
  const cdsRows = ofType('cds')
  const codingRows =
    cdsRows.length > 0 ? cdsRows : ofType('mature_protein_region_of_cds')
  const wholeFeatureIsCoding =
    featureType === 'mature_protein_region_of_cds' ||
    (featureType === 'cds' && codingRows.length === 0)
  const { phase } = feature
  const cds = wholeFeatureIsCoding
    ? [
        {
          start: 0,
          end: feature.end - feature.start,
          type: 'CDS',
          phase: typeof phase === 'number' ? phase : undefined,
        },
      ]
    : filterSuccessiveElementsWithSameStartAndEndCoord(codingRows)
  const exons = filterSuccessiveElementsWithSameStartAndEndCoord(ofType('exon'))
  // annotated UTRs are deliberately not read: a UTR is just the exonic sequence
  // outside the CDS, so the renderer derives the split from cds+exons. Trusting
  // the annotation meant a transcript that named only one of its UTRs lost the
  // other side from the cDNA entirely.
  return { cds, exons }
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
  const children = prepareSubfeatures(feature)
  const { cds, exons } = processFeatureData(children, feature)
  return displayStrand(feature, revcomp) === -1
    ? handleReverseStrand(sequence, cds, exons)
    : { ...sequence, cds, exons }
}
