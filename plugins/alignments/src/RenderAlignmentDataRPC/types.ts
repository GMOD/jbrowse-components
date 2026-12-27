/**
 * Pileup Data RPC Types
 *
 * COORDINATE SYSTEM: all position arrays are absolute genomic uint32.
 * Every GPU shader consumes absolute uint32 positions and converts to
 * clip space via hp-math. See agent-docs/reference/GPU.md.
 */

import type { InsertSizeBand } from '../shared/insertSizeStats.ts'
import type { BaseLayer, WorkerFacet } from '../shared/types'
import type { AssemblyRefNames } from '../shared/util.ts'
import type { InterbaseIndicatorRule, ReadKeys } from '@jbrowse/alignments-core'
import type { LodTier } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { GatedFetchArgs } from '@jbrowse/core/rpc/byteBudget'
import type { AdapterRefName, Region } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type Flatbush from '@jbrowse/core/util/flatbush'

// Args for the single RenderAlignmentData RPC. The worker has no chain mode:
// chain identity is joined on the main thread (`attachChainFields`), and the
// one thing chains change about a fetch is the unit a facet keeps whole
// (`WorkerFacet.unit`). Every read filter rides `filter`, the read fields of
// the display's predicate list, the grouped-by-read-name ones included.
export interface RenderAlignmentDataArgs extends GatedFetchArgs {
  adapterConfig: Record<string, unknown>
  regions: Region[]
  filter?: FieldPredicate[]
  // `encoding.color.field`, which ships a value per read under a tag, an
  // attribute or `mateRefName` and is read by no other field
  colorField?: string
  // `tooltip.field`, the read hover's first line, read per drawn read; unset
  // or '' ships no column
  tooltipField?: string
  // the per-base layer, which extracts beside whatever fills the reads
  baseLayer?: BaseLayer
  // Tag name for tag-sort. Only the tag is sent to the worker (not the
  // full SortColumn), so changing sort position within a tag sort doesn't
  // invalidate the fetched data — main-thread layout re-runs instead.
  sortTag?: string
  showSoftClips?: boolean
  // Tier-1 refetch (in rpcProps): when the coverage band is off — the
  // LGVSyntenyDisplay default — the worker skips every band computation and
  // ships an empty coverage depth array, sparing the band's CPU time and the
  // region-width depth arrays a whole-chromosome synteny view would hold.
  // The pileup's low-frequency mismatch/indel fade is unaffected (frequencies
  // are computed from the full depth sweep regardless). Defaults true.
  showCoverage?: boolean
  // The fewest reads that must carry a sub-pixel mark for its frequency byte to
  // survive (`passesReadCountFloor`): the display's `minSupportingReads`, 1 on
  // a synteny display. Defaults to MIN_SUPPORTING_READS.
  minSupportingReads?: number
  interbaseIndicators?: InterbaseIndicatorRule
  // Whether the reply carries the splice junctions and fetches their motifs:
  // `hasJunctions && (coverage.show || junctions.show)`, so with coverage shown a
  // junctions toggle refetches nothing, and with both off, or on a display with
  // no junctions band, no fetch reads sequence for arcs nothing draws. Defaults
  // true.
  junctions?: boolean
  // In-track stacked grouping: the worker partitions the fetch into N ordered
  // groups and returns one WorkerPileupData per group, keeping each `unit`
  // whole. In rpcProps, since changing it re-partitions.
  facet?: WorkerFacet
  // `normalInsertSize`'s band, by which `svKind` files a too-close LR pair,
  // sent only while the facet or the filter reads `svKind`; unset, each
  // region's sampled band decides.
  pinnedInsertSizeBand?: InsertSizeBand
  // Written where the regions are renamed (`respellRefNames`), never by a
  // display: the names the facet and the color key a read's references by.
  refNames?: AssemblyRefNames
  // Which detail tier a tiered adapter should serve. Set only by the synteny
  // displays, whose PIF adapters carry a coarse no-CIGAR tier for zoomed-out
  // views; read adapters have no tiers and ignore it. A call-site argument
  // rather than an `rpcProps()` field, like `perBaseBinBp` below: it swings
  // with zoom, and the display declares it in its `zoomFetchArgs`, so a tier
  // flip refetches the regions on screen and leaves the rest alone.
  lodTier?: LodTier
  /**
   * `subPixelBinBp` off the display's debounced zoom: genomic bp one per-base
   * cell stands for, and so the stride the two per-base color modes sample the
   * CIGAR at. Defaults to 1 (every aligned base).
   *
   * A call-site argument rather than an `rpcProps()` field, for the reason
   * `byteLimit` is one — it swings with zoom, and in the payload each swing is a
   * `SettingsInvalidate` that drops every fetched region. The display declares
   * it in its `zoomFetchArgs` instead, so a bin flip refetches the regions on
   * screen and leaves the rest alone ("Neither worker budget may be an RPC cache
   * key", in REGION_TOO_LARGE.md §"How the verdict is built").
   */
  perBaseBinBp?: number
}

export type { CoverageTooltipBin } from '@jbrowse/alignments-core'

export interface ModTooltipEntry {
  count: number
  fwd: number
  rev: number
  probabilityTotal: number
  color: string
  name: string
}

// The worker→main transport payload for one group's reads: everything that is a
// function of the FETCH alone. A wide DTO, but not the whole struct a renderer
// reads — `PileupLayoutArrays` and the two color arrays below are added on the
// main thread, and each tier is a separate type so the worker cannot ship a
// placeholder for a field it has no answer for. `PileupDataResult` at the bottom
// of this file is the fully-tiered value; the tiers themselves are the display's
// invalidation tiers 1/2/3 (LinearAlignmentsDisplay/CLAUDE.md).
//
// The per-feature draw/pack functions depend only on their narrow
// `features/X/types.ts` contract (which the tiered whole structurally satisfies),
// not on any of these. Fields group into row-instanced features (carry `*Ys`,
// packed main-thread post-layout) and position-aggregate features (no `*Ys`,
// pre-packed in the worker as a `*PackedBuffer`).
/**
 * The sample's position events, which the coverage band counts: what the
 * tooltip, the coverage hit test and the allele table read in place of the
 * drawn reads' while a filter leaves reads out of the pileup.
 */
export type SampleEvents = Pick<
  WorkerPileupData,
  | 'gapPositions'
  | 'gapTypes'
  | 'mismatchPositions'
  | 'mismatchBases'
  | 'mismatchStrands'
  | 'interbasePositions'
  | 'interbaseLengths'
  | 'interbaseTypes'
  | 'interbaseReadIndices'
  | 'interbaseSequences'
  | 'numInsertions'
  | 'numSoftclips'
  | 'numHardclips'
>

export interface WorkerPileupData {
  // Read data - positions are absolute genomic uint32
  // [start, end] pairs — the read's true alignment span, never clipped to the
  // region. Clipping to the region is the drawn geometry's job (buildSegments).
  readPositions: Uint32Array
  readFlags: Uint16Array // BAM flags are 16-bit
  readMapqs: Uint8Array // 0-255
  // |TLEN|, never signed — buildBaseFeatureData abs's it, and 0 means unset
  // (unpaired). Float because TLEN outgrows an int16 and the GPU reads it as
  // f32. Consumers can classify it directly; no re-abs.
  readInsertSizes: Float32Array
  readPairOrientations: Uint8Array // 0=unknown, 1=LR, 2=RL, 3=RR, 4=LL
  readStrands: Int8Array // -1=reverse, 0=unknown, 1=forward
  readInterchrom: Uint8Array // 1 = mate on a different chromosome (else 0)
  // Per-read identity for hit testing, dedupe and layout tiebreaks — numeric
  // for BAM/CRAM, spelled back into the `feature.id()` string by `readIdAt` at
  // the few places one escapes. alignments-core/src/readIdentity.ts holds the invariant.
  readKeys: ReadKeys
  // Every read's QNAME as one string plus offsets into it — `readNameAt` slices
  // one back out. See alignments-core/src/readNameBlock.ts for why it is a block and not an
  // array, and what that costs the two consumers that want all of them.
  readNameBlock: string
  readNameOffsets: Uint32Array
  // Mate reference per read as a slot into `nextRefNames` — `nextRefAt` reads
  // one. A string per read held ONE distinct value on the deepest fixture; see
  // shared/readNextRefs.ts.
  readNextRefIds: Int32Array
  nextRefNames: AdapterRefName[]

  // Segment data - per-exon segments for GPU instancing (reads split at skip gaps)
  segmentPositions: Uint32Array // [start, end] absolute pairs per segment
  segmentReadIndices: Uint32Array // parent read index per segment
  segmentEdgeFlags: Uint8Array // bit 0=first segment, bit 1=last segment
  numSegments: number

  // Gap data (deletions/skips) - absolute genomic uint32
  gapPositions: Uint32Array // [start, end] pairs
  gapTypes: Uint8Array // GAP_DELETION / GAP_SKIP (gap.slang)
  gapReadIndices: Uint32Array // maps each gap to its parent read index
  gapFrequencies: Uint8Array // 0-255 representing 0-100% frequency at start position

  // Mismatch data - absolute genomic uint32
  mismatchPositions: Uint32Array
  mismatchBases: Uint8Array // ASCII character code (e.g. 65='A', 67='C', 71='G', 84='T')
  mismatchStrands: Int8Array // -1=reverse, 1=forward (for tooltip strand counts)
  mismatchReadIndices: Uint32Array // maps each mismatch to its parent read index
  mismatchFrequencies: Uint8Array // 0-255 representing 0-100% frequency at position
  mismatchQuals: Uint8Array // per-base Phred quality; QUAL_UNAVAILABLE (255) = none. 0 is a score.

  // Soft clip base data - per-base rendering for showSoftClips feature
  // Absolute genomic uint32 position for each base
  softclipBasePositions: Uint32Array
  softclipBaseBases: Uint8Array // ASCII character code
  softclipBaseReadIndices: Uint32Array // maps each softclip base to its parent read index

  // Interbase data — insertions, soft clips, and hard clips in one buffer
  // stored sequentially as (insertions, softclips, hardclips). The three
  // counts below let consumers slice subranges without re-scanning types.
  interbasePositions: Uint32Array
  interbaseLengths: Uint32Array
  interbaseTypes: Uint8Array // 1=insertion, 2=softclip, 3=hardclip
  interbaseReadIndices: Uint32Array // maps each interbase to its parent read index
  // One per insertion, which lead the layout ('' where the reader kept no
  // bases); a clip has no entry
  interbaseSequences: string[]
  numInsertions: number
  numSoftclips: number
  numHardclips: number
  interbaseFrequencies: Uint8Array // 0-255 representing 0-100% frequency

  // Coverage data - depths[i] covers [coverageStartPos + i, coverageStartPos + i + 1)
  // (bin size is always 1bp). Coverage may extend beyond the requested region.
  coverageDepths: Float32Array
  // Per-strand depths parallel to coverageDepths (forward/reverse read strand).
  // Back the coverage tooltip's strand breakdown; empty when no features.
  coverageFwdDepths: Float32Array
  coverageRevDepths: Float32Array
  coverageMaxDepth: number
  coverageStartPos: number // absolute genomic bp where coverage depths[0] begins
  // Coarse per-bin partial stats (downsampleStatsBins) covering the same span as
  // coverageDepths. Empty with binSize 1 below the cap; populated at whole-
  // chromosome scale so the main-thread autoscale reduce is O(bins) not O(bp)
  // (kills the coverage-band pan/zoom scan). coverageDepths above stays per-bp
  // for hit-test / tooltip. bin b spans [coverageStartPos + b*binSize, +binSize).
  coverageStatsBinSize: number
  coverageStatsMins: Float32Array
  coverageStatsMaxs: Float32Array
  // Pre-packed GPU buffer for the coverage-bar pass (worker-built). Its depth bars are
  // downsampled to a fixed bin cap so its record count (coverageGpuBinCount)
  // tracks screen pixels, not region width — otherwise it overflows the GPU
  // device limit at whole-chromosome scale. coverageBinSize is each bar's width
  // in bp (1 = per-bp), fed to the shader's binSize uniform. coverageDepths
  // above stays per-bp for hit-test / stats. Main thread uploads directly.
  coverageBinSize: number
  coverageGpuBinCount: number
  coveragePackedBuffer: ArrayBuffer

  // The coverage band's segment layers, each as its packed instance buffer
  // and nothing else. Worker-built, uploaded verbatim by the GPU renderer, and
  // read in place by the Canvas2D draw, the SVG export and the interbase hit
  // test — so a mark is hit-tested against the record that was painted rather
  // than a second copy of it. `readInterbaseSegments` (alignments-core) is the
  // decode side; the field offsets are Slang codegen, so nothing here restates
  // a record shape.

  // The SNP pass. yOffset/segHeight are fractions of THIS position's
  // coverage bar; relDepth = totalDepthAtPos / regionMaxDepth scales it at draw
  // time.
  snpPackedBuffer: ArrayBuffer

  // The interbase pass: the histogram's stacked insertion/softclip/
  // hardclip bars, hanging from the top of the coverage area, in ascending
  // position order with one position's segments consecutive.
  interbasePackedBuffer: ArrayBuffer
  // The denominator those stack fractions were baked against: the region's PEAK
  // READ DEPTH, floored at 1, or 0 when the region has no interbase events at
  // all. Not a count of interbase events despite the name — a bar of N events
  // is `N / interbaseMaxCount` in the buffer and `interbaseBarHeightPx` puts it
  // back on the display's autoscaled depth axis, which is what makes the
  // interbase bars readable against the coverage bars beside them.
  interbaseMaxCount: number

  // The indicator triangles, at the positions where interbase events are a
  // significant fraction of local depth, each with its most common event's
  // type code (1 insertion, 2 softclip, 3 hardclip): the x and color lanes of
  // render-core's point mark.
  indicatorPositions: Uint32Array
  indicatorTypes: Float32Array

  // Per-position modification aggregates for the coverage tooltip, as flat
  // transferable arrays (shared/modTooltipIndex.ts, which owns the layout and
  // says why it is not a Record). Read one position at a time by
  // `modTooltipEntriesAt`; zero-length when the per-base layer is not
  // modifications/methylation.
  modTooltipPositions: Uint32Array
  modTooltipOffsets: Uint32Array
  modTooltipCounts: Uint32Array
  modTooltipFwd: Uint32Array
  modTooltipRev: Uint32Array
  modTooltipProbTotals: Float64Array
  modTooltipColors: Uint32Array
  modTooltipLabelIds: Uint16Array
  modTooltipLabels: string[]

  // Raw per-read tag value strings (parallel to readKeys) in tag color mode,
  // empty otherwise. The main thread bakes these into readFillColors via
  // colorTagMap.
  readTagValues: string[]

  // Modification data (MM tag) - absolute genomic uint32
  modificationPositions: Uint32Array
  // Packed ABGR u32 per modification; alpha byte encodes visual opacity (quadratic).
  modificationColors: Uint32Array
  // Raw probability 0-255; separate from alpha to avoid lossy quadratic roundtrip in tooltip.
  modificationProbabilities: Uint8Array
  modificationReadIndices: Uint32Array // maps each modification to its parent read index
  modificationTypeIndices: Uint8Array // index into modificationTypes
  modificationTypes: string[]
  // 1 = the no-mod bucket (this call says the base is UNmodified, and its
  // probability is the confidence of that). modType stays the canonical mod code
  // in both buckets, so this is the only thing that tells them apart.
  modificationNoMod: Uint8Array
  // `cytosineContextLevelOf` names each methylation call's context; 0 for none.
  modificationContexts: Uint8Array

  // Per-base quality overlay data — only populated under the perBaseQuality base layer.
  // One entry per ref-aligned base inside the region; main thread paints
  // overlay rects on top of the GPU-rendered read body.
  perBaseQualPositions: Uint32Array // absolute genomic uint32
  perBaseQualScores: Uint8Array // raw 0-255 quality score
  perBaseQualReadIndices: Uint32Array // maps to parent read index

  // Per-base lettering overlay data — only populated under the `base` layer.
  // One entry per ref-aligned base; every
  // base is drawn in its nucleotide color via the shared mismatch pass.
  perBaseLetterPositions: Uint32Array // absolute genomic uint32
  perBaseLetterBases: Uint8Array // uppercase ASCII base code
  perBaseLetterReadIndices: Uint32Array // maps to parent read index

  // The modification-coverage pass: the band's stacked colored bars. Same
  // per-position fraction contract as snpPackedBuffer above, with an ABGR u32
  // per segment in place of a color type.
  modCovPackedBuffer: ArrayBuffer

  // The depth the secondary alignments add, per bp as runs, for the coverage
  // tooltip and the tables (`secondaryDepthAt`). Empty when no read is secondary.
  secondaryDepthRunStarts: Uint32Array
  secondaryDepthRunValues: Float32Array

  // Junction arc data (splice junctions from skip gaps). One entry per junction,
  // parallel across all nine arrays. Strand votes and motif halves ship raw
  // because a region holding one end of a junction can settle neither — both are
  // resolved by mergeJunctions (features/junctions/junctions.ts).
  junctionX1: Uint32Array // absolute genomic bp (junction start)
  junctionX2: Uint32Array // absolute genomic bp (junction end)
  junctionCounts: Uint32Array // supporting reads per junction, all strands
  junctionFwd: Uint32Array // of those, reads tagged forward-strand
  junctionRev: Uint32Array // of those, reads tagged reverse-strand
  junctionDonors: Uint8Array // encoded donor dinucleotide (features/junctions/motif.ts)
  junctionAcceptors: Uint8Array // encoded acceptor dinucleotide
  junctionSplitClass: Uint8Array // a JUNCTION_KINDS index (features/junctions/junctionClass.ts)
  junctionDepths: Uint32Array // a split junction's coverage depth at its feet in this region, 0 when neither is in it or no split read made it
  junctionMapq0: Uint32Array // two per junction, the reads whose piece at its start, then at its end, is at MAPQ 0; 0 for a splice
  junctionReadGaps: Int32Array // the read gap most of a split junction's reads carry (`JoinEvidence`)
  junctionReadGapReads: Uint32Array // how many carry it, 0 for a gap inside one record
  junctionPartnerIndices: Uint32Array // the junctions joining another reference, by index
  junctionPartnerRefNames: string[] // each one's partner refName, as the SA tag spells it
  junctionPartnerFeet: Int8Array // two per join, the way its start's and end's feet run (1 forward, -1 back)

  // All detected modification types in this region (detected during feature processing)
  detectedModifications: string[]

  // The short/normal/long |TLEN| thresholds for insert-size coloring: robust
  // median ± 3·1.4826·MAD over the fetch's primary proper pairs that pass
  // dedupe and `minMapq`, before the category filters and facet sections drop
  // or split any (see
  // computePairedInsertSizeStats / getInsertSizeStats). Absent
  // when the fetch has no usable paired sample, which classifyInsertSize reads
  // as "everything normal".
  insertSizeStats?: InsertSizeBand

  // Per-read tag values for a tag sort, parallel to readKeys; the
  // `readTagValues` array itself when the reads are colored by the same tag.
  // The main thread lays out from them, so moving the sort needs no refetch.
  sortTagValues?: string[]

  // Per-read mate position (PNEXT) for main-thread arc computation
  readNextPositions: Uint32Array

  // Per-read SA tag strings, for the main thread's chain readers — the arc
  // computation and `readGroupConnections`. Absent when no read in the
  // group carried one, which is the deep short-read case and every synteny one;
  // see `extractFeatureArrays` for why that is the whole of the optimization
  // here and why the walk itself is unconditional.
  readSuppAlignments?: string[]

  // Per-read `tooltip.field` values, the read hover's first line, '' where the
  // field read nothing. Absent when the field is unset or nothing answered it.
  readTooltipValues?: string[]

  // Per-read synteny block description, its hover lines joined by newlines,
  // shown in place of a read's own. Absent when no read carries a `mate`,
  // which no BAM or CRAM record does.
  readBlockLines?: string[]

  // Per-read category bits (`@jbrowse/alignments-core`'s readCategoryBits.ts),
  // answered over the whole record rather than the gap arrays, which hold only
  // the part of a read inside the region.
  readCategoryBits: Uint8Array

  // Per-read soft/hard-clip length at the 5' start of the read, in read
  // coordinates (getClip, strand-aware). Read-order sort key so split segments
  // chain in true read order rather than genomic order (see readGroupConnections).
  readClipAtStart: Uint32Array

  // Per-read bases the record aligns (M, I, =, X), 0 for a read with no SA
  // tag: with `readClipAtStart`, where a split piece ends along the read.
  // Absent when no read carried an SA tag.
  readAlignedBases?: Uint32Array

  // The sample's position events, shipped only while the filter leaves some of
  // the section's reads out of the pileup
  sampleEvents?: SampleEvents
}

// Which policy set the row cap a layout pass ran under. Not a severity ranking —
// each is a different answer, and the UI reads them for different reasons. Four
// can surface as a `clippedBy`; `'uncapped'` is a cap source that by definition
// never becomes one, which is why the affordance rules only name four.
//
//   'ceiling'  the display-wide `maxHeight`. Draws `PileupTruncationRule`; the
//              per-lane expand is deliberately NOT offered, because it banks an
//              override OF `maxHeight` and would hand back the identical cap.
//   'budget'   this lane's slice of the fit-to-viewport split. The one the label
//              chip's expand can actually raise.
//   'override' a cap the user set themselves (chip expand, or a height drag), so
//              anything it hides is their own doing and neither signal fires.
//   'collapse' `collapseSections` — one row, depth in the tint layer. Clipped
//              whenever features overlap, and the chip expands it to a stack.
//   'uncapped' no cap; can never clip.
export type RowCapSource =
  | 'ceiling'
  | 'budget'
  | 'override'
  | 'collapse'
  | 'uncapped'

// A row cap and the policy that set it, travelling together: a layout pass that
// is handed one can record what clipped it (`clippedBy`) without the caller
// having to work it back out. `groupLayout.ts` builds every instance — see
// `tighterCap`, which is the one place the budget and the ceiling are compared.
export interface RowCap {
  rows: number
  source: RowCapSource
}

export const UNCAPPED: RowCap = {
  rows: Number.POSITIVE_INFINITY,
  source: 'uncapped',
}

// What main-thread layout adds (tier 2): a row per feature, and everything that
// can only be derived once rows are placed. Every field here is a function of the
// worker arrays AND the placement pass, so no producer of `WorkerPileupData` can
// state one — which is the whole reason this is a separate interface rather than
// eleven placeholders in the worker's return.
//
// `cloneWithLayout` is the one place that builds the set; `withoutLayout` is the
// zero-row answer for data no placement ran on (an empty region, a lane drawing
// only its coverage band).
export interface PileupLayoutArrays {
  readYs: Uint16Array // pileup row (0-65535 sufficient)
  gapYs: Uint16Array
  mismatchYs: Uint16Array
  softclipBaseYs: Uint16Array
  interbaseYs: Uint16Array
  modificationYs: Uint16Array
  perBaseQualYs: Uint16Array
  perBaseLetterYs: Uint16Array

  // Rows this region's stack occupies. Shared across the regions laid out
  // together, so it is the group's height, not this region's.
  maxY: number

  // WHICH cap clipped the stack, or absent when nothing was hidden. Reads beyond
  // the cap collapse onto the bottom row, and which cap did it decides what the
  // UI may offer: only `'budget'` and `'collapse'` can be expanded out of.
  //
  // The layout pass is handed its cap with this label attached (`RowCap`), so it
  // records what bound it rather than leaving the answer to be reconstructed
  // afterwards from a row count.
  clippedBy?: RowCapSource

  // Chain-mode read overlaps: genomic intervals where two reads in the same
  // chain (and thus the same row) overlap, each with its kind (two mates, or a
  // split segment), which overlap.slang paints. Absolute genomic uint32 like all
  // worker output; per region, so no cross-region pass.
  overlapPositions: Uint32Array // [start, end] absolute genomic uint32 pairs
  overlapYs: Uint16Array // shared chain row for each overlap
  overlapKinds: Uint8Array // OVERLAP_SEGMENTS or OVERLAP_MATES

  // Linked-read straight-line connections, with a per-endpoint Y (mates can sit on different rows when `sortColumn`
  // is in effect) and a per-line palette index. Cross-region pairs are
  // excluded — the connector mark draws those (ADR-225), since this pass is one
  // region per buffer. Absolute genomic uint32 like all worker output (per
  // ARCHITECTURE.md coordinate convention).
  linkedReadLinePositions: Uint32Array // [bp1, bp2] pairs
  linkedReadLineYs: Uint16Array // [y1, y2] paired per line
  linkedReadLineColorTypes: Uint16Array // each line's arc palette slot
  numLinkedReadLines: number

  // Flatbush R-tree over chain bounding boxes for spatial hit testing. Stored as
  // the live Flatbush instance (not an ArrayBuffer) — chain layout runs on the
  // main thread, so there is no transfer boundary requiring serialization.
  chainFlatbush?: Flatbush

  // Flatbush R-tree over modification points for spatial hit testing. Flatbush
  // item index == modification index.
  modFlatbush?: Flatbush
}

// Chain identity for one region's reads, joined on the main thread from every
// displayed region (`attachChainFields`). Chain indices are numbered per region;
// `chainNames` is what joins them across regions and lanes.
export interface ChainFields {
  readChainIndices: Uint32Array
  // CHAIN_SUPP_* / CHAIN_SPLIT_* bits — see shared/types.ts
  readChainHasSupp: Uint8Array
  // One entry per chain, indexed by `readChainIndices`' values.
  chainAbsMinStarts: Uint32Array
  chainAbsMaxEnds: Uint32Array
  // The layout's packing key: |TLEN| for a lone read, else the span
  chainDistances: Uint32Array
  // QNAME, or a unique synthetic key where one would join unrelated records
  // (`chainGroupingKey`)
  chainNames: string[]
  chainFirstReadIndices: Uint32Array
}

// The layout's input: fetched data, with chain identity attached in chain mode.
export interface ChainedPileupData
  extends WorkerPileupData, Partial<ChainFields> {}

export type ChainPileupData = WorkerPileupData & ChainFields

// Rows placed, colors not yet baked. Only the layout pipeline names this: it is
// the input `applyReadColorsByGroup` takes and nothing else reads, so a consumer
// asking for `PileupDataResult` cannot be handed a half-baked one.
export interface LaidOutPileupData
  extends ChainedPileupData, PileupLayoutArrays {}

// The per-read fill under a baked field, a tag's or mapq's: packed ABGR u32
// per read (0 = no color). Baked on the main thread by `overlayReadFillColors`
// from `readTagValues` or `readMapqs`, so no color table
// crosses the worker boundary — the discover→assign→refetch loop that made
// `colorTagMap` a tier-1 trap is structurally impossible. Empty under the fields
// that bake no per-read color, which leaves the shader on its palette fallback.
export interface FillColoredPileupData extends LaidOutPileupData {
  readFillColors: Uint32Array
}

// The whole tiered value: worker arrays + layout + both color bakes. What every
// renderer, hit test and overlay reads.
//
// `readColorCategories` is one RC_* index per read (read.slang), baked by
// `overlayReadColorCategories` — which takes `FillColoredPileupData` because the
// `noTagValue` bucket is decided from the baked `readFillColors`. That ordering
// used to be a comment; it is now the signature.
export interface PileupDataResult extends FillColoredPileupData {
  readColorCategories: Uint8Array
}

// The chain fields are attached as a set or not at all, so one guard narrows
// them together. Generic so the guard keeps whichever tier it was handed.
export function isChainData<T extends ChainedPileupData>(
  data: T,
): data is T & ChainFields {
  return data.readChainIndices !== undefined
}

// One stacked section: a group key + its display label + the per-group pileup
// data. Ungrouped fetches return a single group with `key: ''`, giving one
// uniform code path for grouped and ungrouped reads.
export interface AlignmentGroup {
  key: string
  label: string
  data: WorkerPileupData
  // Only on the overflow bucket (`OVERFLOW_GROUP_KEY`): the group keys this call
  // merged into it. `MAX_GROUPS` is enforced per call and one call sees one
  // region, so the count baked into `label` here describes THIS region — the
  // drawn lane holds the union across every fetched one. `orderedGroups` unions
  // these and relabels; nothing else reads them.
  mergedKeys?: string[]
  // A haplotype lane's, as `lanePhaseSets` names them: this call's region alone,
  // unioned over the drawn lane as `mergedKeys` is.
  phaseSets?: string[]
}

// The RenderAlignmentData RPC return: one group for an ungrouped fetch, and
// none for a faceted fetch of a region with no reads.
export interface GroupedAlignmentsResult {
  groups: AlignmentGroup[]
  /**
   * What the index quoted for this region, when the fetch carried a `byteLimit`
   * and the adapter had an estimate to give. Carried back on the success path
   * too, so the display's gate re-anchors its stored estimate on every fetch
   * rather than only on the ones it refuses.
   */
  bytes?: number
  /**
   * The tier this region was fetched at, echoed so a lookup by id against the
   * adapter (the feature-details fetch) asks the tier the ids came from — a
   * tiered adapter numbers its coarse and fine rows from different file
   * offsets, and the region on screen may predate a tier flip.
   */
  lodTier?: LodTier
  /** The tags `filter` tests that no read here carries (`unreadTagFields`). */
  unreadFilterFields?: string[]
}
