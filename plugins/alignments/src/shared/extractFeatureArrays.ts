import { getClip, getLengthSansClipping } from '@jbrowse/cigar-utils'

import { PerBaseColumns } from '../features/alignedBaseWalk.ts'
import {
  dropBisulfiteConversions,
  extractBisulfite,
  extractMethylation,
  extractModifications,
} from '../features/modification/extract.ts'
import { extractPerBaseLetter } from '../features/perBaseLetter/extract.ts'
import { extractPerBaseQuality } from '../features/perBaseQuality/extract.ts'
import { colorFieldKindOf } from './colorFieldDefs.ts'
import {
  extractCigarFeatures,
  extractCigarFeaturesFromString,
  isMismatchFeature,
} from './extractCigarFeatures.ts'
import { extractFeatureTagValue } from './extractFeatureTagValue.ts'
import { fieldTag } from './facetLabels.ts'
import { fieldValues } from './groupFeatures.ts'
import { categoryBitsOf, saTagOf } from './splitAlignment.ts'
import { isMethylationView } from './types.ts'
import { getMateRefName, getStrand } from './util.ts'

import type { BaseLayer } from './types.ts'
import type { AssemblyRefNames } from './util.ts'
import type {
  FeatureData,
  GapData,
  HardclipData,
  InsertionData,
  MismatchData,
  ModificationEntry,
  SoftclipData,
} from './webglRpcTypes.ts'
import type { Feature, ProgressReporter, Region } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type { ModificationType } from '@jbrowse/modifications-utils'

interface ExtractOpts {
  colorField?: string
  baseLayer?: BaseLayer
  showSoftClips: boolean
  region: Region
  sortTag?: string
  // Genomic bp one per-base cell stands for (`subPixelBinBp`, resolved on the
  // display). 1 emits every aligned base; larger samples one per window. The two
  // per-base color modes are the only walls this pipeline paints — one entry per
  // aligned base of every read — so they are the only extracts that read it, and
  // every sparse mark below still emits at full resolution.
  perBaseBinBp: number
  // reference for the bisulfite color mode (read-vs-reference C->T comparison)
  regionSequence?: string
  regionSequenceStart?: number
  // `facetFieldColorValues` over the whole fetch
  colorValues?: ReadonlyMap<Feature, string>
  refNames?: AssemblyRefNames
}

/**
 * Each read's value for a color field read as a facet reads it, undefined for
 * a tag or a field with colors of its own. Taken over the whole fetch, before
 * a facet partitions it, since a value can be the read's chain's
 * (`alignedRefNames`) and a section holds only some of a chain.
 */
export function facetFieldColorValues(
  colorField: string | undefined,
  sample: Feature[],
  jexl?: JexlInstance,
  refNames?: AssemblyRefNames,
): ReadonlyMap<Feature, string> | undefined {
  if (
    colorField === undefined ||
    colorFieldKindOf(colorField) !== 'tag' ||
    fieldTag(colorField)
  ) {
    return undefined
  }
  const values = fieldValues(colorField, sample, jexl, refNames)
  return new Map(sample.map((feature, i) => [feature, values[i]!]))
}

// Outside the modifications layer the MM tag answers one question, which types
// the reads carry, for the Color by menu, and a sample answers it: finding the
// tag is a walk of the read's whole tag block, 26 ms against a 279 ms BAM
// decode over 153,677 short reads that carry none. The layer itself scans
// every read, so its type list is whole.
export const MOD_TYPE_SAMPLE_READS = 1000

export function extractFeatureArrays<T extends FeatureData>(
  featuresArray: Feature[],
  buildFeatureData: (feature: Feature) => T,
  opts: ExtractOpts,
  report?: ProgressReporter,
) {
  const {
    colorField,
    baseLayer,
    showSoftClips,
    region,
    sortTag,
    perBaseBinBp,
    colorValues,
  } = opts
  const { regionSequence, regionSequenceStart } = opts
  const detectedModifications = new Set<string>()
  // Unique (strand, type) pairs across all reads → global simplex resolution.
  const seenModTypes = new Map<string, ModificationType>()

  const features: T[] = []
  const cigarOutput = {
    gaps: [] as GapData[],
    mismatches: [] as MismatchData[],
    insertions: [] as InsertionData[],
    softclips: [] as SoftclipData[],
    hardclips: [] as HardclipData[],
  }
  const modifications: ModificationEntry[] = []
  // Bisulfite only: informative C->T calls per position, the coverage bar's
  // denominator. Stays empty in every other color mode.
  const bisulfiteCallCounts = new Map<number, number>()
  const perBaseQualities = new PerBaseColumns()
  const isPerBaseQualityMode = baseLayer?.field === 'baseQuality'
  const perBaseLetters = new PerBaseColumns()
  const isPerBaseLetterMode = baseLayer?.field === 'base'
  const tagColorValues: string[] = []
  const nextPositions: number[] = []
  // Walked whatever the settings, and shipped only when some read actually had
  // one.
  //
  // The walk is not free — `saTagOf` scans the read's whole tag
  // block, 18.1ms over 153,677 reads on the deepest short-read fixture — and it
  // was briefly gated on `readConnections !== 'off'` on the grounds that the arc
  // computation is the only consumer. It is not: linked reads, the curved
  // connectors (`readGroupConnections`) and a breakpoint split view drawing
  // over this display read the same tags under settings of their own, so a gate
  // on connections takes their off-screen segments away. What does gate it is
  // the read itself: a record of a chimeric alignment is clipped, so a read
  // with no clip at either end (`hasEndClip`) is not walked — 27 ms to 4 ms on
  // that fixture, where 1,430 of the reads are clipped (saClipGate.probe.ts).
  // CRAM reads have no `hasEndClip` on purpose: their tag lookup is a map probe,
  // and the gate measured slower there (`CramSlightlyLazyFeature.getTag`).
  //
  // What the gate was really buying was the CLONE, and `hasSuppAlignment` keeps
  // that half: structured clone is priced by object count, and on that fixture
  // the array is empty on every one of the 153,677 reads, so it now ships as
  // one `undefined` rather than as 153,677 empty strings. `readSuppAlignments`
  // is already an optional field every reader guards, so nothing downstream
  // learns a new shape.
  const suppAlignments: string[] = []
  let hasSuppAlignment = false
  const categoryBits = new Uint8Array(featuresArray.length)
  // Soft/hard-clip length at the 5' start of the read in read coordinates
  // (getClip already accounts for strand). This is the read-order sort key that
  // lets the main thread chain split segments in true read order rather than
  // genomic order. Synteny features have no CIGAR and contribute 0.
  const clipAtStart: number[] = []
  // The read bases each record aligns, beside its start clip: with it, where
  // the record ends along the read. Asked only of a record with an SA tag, the
  // one a split junction is classed from.
  const alignedBases: number[] = []
  const colorTag = fieldTag(colorField)
  // Chromosome painting reuses the tag channel: both resolve one string per
  // read that the main thread bakes into a color (see buildReadFillColors), so
  // the mate refName travels as a `tagColorValues` entry rather than earning a
  // parallel array. The `?? ''` is a feature with neither of the two sources
  // `getMateRefName` reads — a synteny block's `mate`, a BAM read's `next_ref`
  // — which is uncolored rather than a hash of the empty string.
  const isMateRefNameMode = colorField === 'mateRefName'
  const paintsModificationMarks = baseLayer?.field === 'modifications'
  // A sort on the tag the reads are colored by shares their column, which
  // structured clone then ships once
  const sortsByColorTag = !!colorTag && colorTag === sortTag
  const sortTagValues: string[] | undefined = !sortTag
    ? undefined
    : sortsByColorTag
      ? tagColorValues
      : []

  // readIndex is the feature's position here; it equals its index in the
  // returned `features` array and the per-read TypedArrays (buildBaseReadArrays),
  // so every primitive carries that integer instead of the string feature id.
  for (let readIndex = 0; readIndex < featuresArray.length; readIndex++) {
    report?.()
    const feature = featuresArray[readIndex]!
    const featureStart = feature.get('start')
    // Resolved once, through the one accessor, and handed to every extractor
    // below — so no per-feature pass can re-derive strand from a SAM flag.
    const strand = getStrand(feature)

    const featureData = buildFeatureData(feature)
    features.push(featureData)

    nextPositions.push((feature.get('next_pos') as number | undefined) ?? 0)
    const isMismatch = isMismatchFeature(feature)
    const sa = saTagOf(feature)
    hasSuppAlignment ||= sa !== ''
    suppAlignments.push(sa)
    categoryBits[readIndex] = categoryBitsOf(
      feature,
      featureData.flags,
      sa,
      featureData.pairOrientation,
    )
    // Read once: it drives both the start clip and the indel walk below.
    const cigarString = isMismatch
      ? ''
      : ((feature.get('CIGAR') as string | undefined) ?? '')
    // clipAtStart: an alignment feature reads the start clip straight off its
    // record (`clipLengthAtStartOfRead`, required by MismatchFeature), avoiding
    // a full per-read CIGAR string build. Synteny features carry only a CIGAR
    // string, so parse that instead.
    clipAtStart.push(
      isMismatch
        ? feature.clipLengthAtStartOfRead
        : getClip(cigarString, strand),
    )
    alignedBases.push(
      sa === ''
        ? 0
        : isMismatch
          ? feature.alignedReadBases
          : getLengthSansClipping(cigarString),
    )

    if (colorTag) {
      tagColorValues.push(extractFeatureTagValue(feature, colorTag))
    } else if (colorValues) {
      tagColorValues.push(colorValues.get(feature)!)
    } else if (isMateRefNameMode) {
      tagColorValues.push(getMateRefName(feature, opts.refNames) ?? '')
    }

    if (sortTagValues && sortTag && !sortsByColorTag) {
      sortTagValues.push(extractFeatureTagValue(feature, sortTag))
    }

    // Alignment features (BAM/CRAM) implement forEachMismatch; drive CIGAR
    // extraction off it directly rather than allocating a Mismatch[] per read.
    // A synteny feature (LGVSyntenyDisplay reuses this path) has no such method
    // but does carry a CIGAR string, so it walks that instead — an assembly
    // alignment's indels are the whole point of drawing it. A PIF's coarse tier
    // carries no CIGAR at all, and an empty string walks to nothing.
    //
    // Clipped to the region, which for reads far larger than the viewport
    // (whole-chromosome assembly contigs) skips walking the off-screen bulk of
    // the CIGAR. Widened a base each side because the walk's window test is
    // half-open: an intron abutting the region, as every intron does when
    // collapsed-intron padding is 0, overlaps no base of it and was dropped.
    const mismatchesBefore = cigarOutput.mismatches.length
    if (isMismatch) {
      extractCigarFeatures(
        feature,
        readIndex,
        featureStart,
        strand,
        cigarOutput,
        showSoftClips,
        region.start - 1,
        region.end + 1,
      )
    } else if (cigarString) {
      extractCigarFeaturesFromString(
        feature,
        cigarString,
        readIndex,
        featureStart,
        strand,
        cigarOutput,
        showSoftClips,
        region.start - 1,
        region.end + 1,
      )
    }

    const modData =
      paintsModificationMarks || readIndex < MOD_TYPE_SAMPLE_READS
        ? extractModifications(
            feature,
            readIndex,
            featureStart,
            strand,
            region,
            baseLayer,
            detectedModifications,
            seenModTypes,
            modifications,
          )
        : undefined

    if (isMethylationView(baseLayer) && modData) {
      extractMethylation(
        readIndex,
        featureStart,
        strand,
        region,
        modData,
        modifications,
        baseLayer.filter,
      )
    }

    if (baseLayer?.field === 'bisulfite' && regionSequence !== undefined) {
      dropBisulfiteConversions(
        feature,
        strand,
        cigarOutput.mismatches,
        mismatchesBefore,
        regionSequence,
        regionSequenceStart ?? region.start,
      )
      extractBisulfite(
        feature,
        readIndex,
        featureStart,
        strand,
        region,
        regionSequence,
        regionSequenceStart ?? region.start,
        baseLayer.filter.context,
        baseLayer.unmodified,
        modifications,
        bisulfiteCallCounts,
      )
    }

    if (isPerBaseQualityMode) {
      extractPerBaseQuality(
        feature,
        featureData.flags,
        readIndex,
        region,
        perBaseBinBp,
        perBaseQualities,
      )
    }

    if (isPerBaseLetterMode) {
      extractPerBaseLetter(
        feature,
        readIndex,
        region,
        perBaseBinBp,
        perBaseLetters,
      )
    }
  }

  // modifications is intentionally left in read-arrival order: every downstream
  // consumer (buildModificationArrays' modType→index Map, buildModTooltipData's
  // position/modKey grouping, computeModificationCoverage's per-position sort)
  // groups by an explicit key, so array order is never observed. Sorting it —
  // localeCompare over a per-base nanopore array of 100k+ entries — was pure
  // overhead; don't reintroduce it.
  return {
    features,
    ...cigarOutput,
    modifications,
    bisulfiteCallCounts,
    perBaseQualities,
    perBaseLetters,
    tagColorValues,
    sortTagValues,
    nextPositions,
    // See its declaration: `undefined` when no read in this group carried an SA
    // tag, which is the deep short-read case and every synteny one.
    suppAlignments: hasSuppAlignment ? suppAlignments : undefined,
    categoryBits,
    clipAtStart,
    alignedBases,
    detectedModifications,
    // Raw (strand, type) pairs seen in this call. The worker merges these across
    // groups and resolves simplex globally so modification coloring is identical
    // in every section (see detectSimplexModifications in the worker entry).
    seenModTypes,
  }
}
