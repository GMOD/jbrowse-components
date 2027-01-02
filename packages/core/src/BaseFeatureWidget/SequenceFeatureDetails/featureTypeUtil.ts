import {
  DEFAULT_CANONICAL_TRANSCRIPTS,
  isoformScorer,
  rankIsoforms,
  serializedIsoformReader,
} from '../../util/isoformRank.ts'
import SimpleFeature from '../../util/simpleFeature.ts'
import { isExonType } from '../../util/transcriptGeometry.ts'
import { isTransSpliced } from '../../util/translateTranscript.ts'
import { sequenceModeNames, sequenceModes } from './sequenceModes.ts'

import type {
  SimpleFeatureSerialized,
  SimpleFeatureSerializedNoId,
} from '../../util/index.ts'
import type { CanonicalTranscripts } from '../../util/isoformRank.ts'
import type { ShowCoordinatesMode } from './model.ts'
import type { SeqType, SequenceDisplayMode } from './sequenceModes.ts'

// these predicates only ever read type/subfeatures, so they accept a bare
// subfeature (no guaranteed uniqueId) as readily as a full feature
const codingTypes = new Set([
  'cds',
  'mature_protein_region_of_cds',
  'mat_peptide',
  'sig_peptide',
  'transit_peptide',
])

export function isCoding(feature: SimpleFeatureSerializedNoId) {
  return codingTypes.has(feature.type?.toLowerCase() ?? '')
}

export function featureHasCDS(feature: SimpleFeatureSerializedNoId) {
  return (
    isCoding(feature) ||
    !!feature.subfeatures?.some(sub => sub.type?.toLowerCase() === 'cds')
  )
}

export function featureHasExon(feature: SimpleFeatureSerializedNoId) {
  return feature.subfeatures?.some(sub => isExonType(sub.type)) ?? false
}

export function featureHasExonOrCDS(feature: SimpleFeatureSerializedNoId) {
  return featureHasExon(feature) || featureHasCDS(feature)
}

/** Whether a subfeature is a transcript-like card rather than a part. */
export function hasSubfeatures(feature: SimpleFeatureSerializedNoId) {
  return !!feature.subfeatures?.length
}

// A container feature's (e.g. a gene's) subfeatures that have children of
// their own: the transcripts the details panel draws as cards. A pick without
// exon or CDS of its own leaves the sequence panel on the container. Each takes
// the uniqueId the details panel gives the same subfeature's card.
export function getTranscripts(
  feature: SimpleFeatureSerialized,
): SimpleFeatureSerialized[] {
  return (feature.subfeatures ?? []).flatMap((sub, idx) =>
    hasSubfeatures(sub)
      ? [{ ...sub, uniqueId: `${feature.uniqueId}_${idx}` }]
      : [],
  )
}

// `transcripts` best first, each with its index: the isoform the canvas gene
// glyph draws first leads, so the panel opens on the transcript the track
// showed
export function rankTranscripts(
  transcripts: SimpleFeatureSerialized[],
  canonical: CanonicalTranscripts = DEFAULT_CANONICAL_TRANSCRIPTS,
) {
  const score = isoformScorer(serializedIsoformReader, canonical)
  return rankIsoforms(
    transcripts.map((transcript, index) => ({ transcript, index })),
    entry => score(entry.transcript),
  )
}

const offeredFor: Record<
  SeqType,
  (feature: SimpleFeatureSerializedNoId) => boolean
> = {
  cds: featureHasCDS,
  protein: featureHasCDS,
  cdna: featureHasExonOrCDS,
  genomic: feature => !featureHasExonOrCDS(feature),
}

// CDS, Protein and cDNA, which join a transcript's parts in genome order
function joinsParts(mode: SequenceDisplayMode) {
  const { seqtype, introns } = sequenceModes[mode]
  return seqtype !== 'genomic' && !introns
}

// the sequence types the selector offers, the first being the default
export function getAvailableModes(feature: SimpleFeatureSerializedNoId) {
  const transSpliced = isTransSpliced(
    new SimpleFeature({ id: '', data: feature }),
  )
  return sequenceModeNames.filter(
    mode =>
      offeredFor[sequenceModes[mode].seqtype](feature) &&
      !(transSpliced && joinsParts(mode)),
  )
}

// The most recent pick this feature offers, so clicking from one gene to the
// next keeps e.g. the protein readout, and picking Genomic on a plain feature
// in between does not cost a gene its Protein.
export function resolveMode(
  recentModes: readonly SequenceDisplayMode[],
  feature: SimpleFeatureSerializedNoId,
) {
  const modes = getAvailableModes(feature)
  return recentModes.find(m => modes.includes(m)) ?? modes[0]!
}

// The coordinate mode a given sequence type actually renders. The setting is
// sticky and global, so a 'genomic' preference picked in e.g. gene mode
// survives a switch to a spliced mode that cannot label genomic positions;
// there it falls back to relative. Shared by the seqtypes (which render it) and
// the menu (which shows it as the checked radio) so the panel can't display one
// coordinate mode while the menu reports another.
export function resolveShowCoordinates(
  setting: ShowCoordinatesMode,
  mode: SequenceDisplayMode,
): ShowCoordinatesMode {
  return setting === 'genomic' && !sequenceModes[mode].genomicCoords
    ? 'relative'
    : setting
}
