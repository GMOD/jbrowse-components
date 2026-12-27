import type { FieldColorValues } from '../shared/fieldColorCandidates.ts'
import type { DisplayConfig } from './renderConfig.ts'
import type {
  GatedFetchArgs,
  RegionTooLargeResult,
} from '@jbrowse/core/rpc/byteBudget'
import type { Region } from '@jbrowse/core/util'
import type { GroupByCandidate } from '@jbrowse/core/util/groupByCandidates'

export interface LabelItem {
  text: string
  textWidth: number
}

export interface RenderFeatureDataArgs extends GatedFetchArgs {
  adapterConfig: Record<string, unknown>
  displayConfig: Omit<DisplayConfig, 'transcriptMode'>
  // Resolved against the zoom by the display, beside `displayConfig` because
  // it is a zoom input rather than a setting.
  transcriptMode: Exclude<DisplayConfig['transcriptMode'], 'auto'>
  // A caller that synthesizes a region must round start/end to integer bp
  // itself; the worker does no defensive re-round.
  region: {
    refName: string
    start: number
    end: number
    assemblyName: string
    // sequence-adapter (FASTA) refName, set by the data-adapter renaming pass
    originalRefName?: string
  }
  // Read by the density gates alone; every zoom-dependent decision arrives
  // resolved.
  bpPerPx: number
  colorByFrame?: boolean
  // The amino-acid overlay, already judged against the zoom. Implies a
  // sequence fetch, which is why it is separate from colorByFrame.
  peptides?: boolean
  // Translation-table fallback for transcripts whose features lack a
  // transl_table attribute.
  geneticCodeId?: number
  // Matched against feature.id() (the uniqueId) rather than run as a jexl
  // filter, since jexlFeatureProxy cannot reach the uniqueId.
  soloFeatureIds?: string[]
  // Hidden wins when a feature is in both this and soloFeatureIds.
  hiddenFeatureIds?: string[]
  // These genes draw every isoform whatever transcriptMode / maxIsoforms would
  // collapse them to.
  expandedGeneIds?: string[]
  maxFeatureDensity?: number
}

export interface GetGroupByCandidatesArgs
  extends
    GatedFetchArgs,
    Pick<
      RenderFeatureDataArgs,
      'adapterConfig' | 'displayConfig' | 'soloFeatureIds' | 'hiddenFeatureIds'
    > {
  regions: Region[]
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    RenderFeatureData: {
      args: RenderFeatureDataArgs
      return: RenderFeatureDataResult
      // Only the data half owns buffers to transfer, so only it is wrapped.
      transferables: FeatureDataResult
    }
    GetBasicGroupByCandidates: {
      args: GetGroupByCandidatesArgs
      return: GroupByCandidate[] | RegionTooLargeResult
    }
  }
}

export interface FeatureDataResult {
  rectPositions: Uint32Array
  rectYs: Float32Array
  rectHeights: Float32Array
  // RGBA packed as a single u32 per rect (R=byte0 … A=byte3), which the rect
  // shader unpacks with bit shifts.
  rectColors: Uint32Array
  rectStrands: Float32Array
  // Bit flags despite the name (`RECT_FLAG_*` in rectInstance.slang): the worker
  // sets the inset bit, and the main-thread layout adds the pileup fade and the
  // sparse-exon floor.
  // Dropping it from the wire saves only the allocation and changes a
  // plugin-ABI type, so it stays (declined 2026-10-02).
  rectDensityFade: Uint32Array
  // LENGTH ZERO when every rect here carries a literal color. The worker has no
  // palette, so a CDS painted by reading frame ships its class and a zero color.
  rectColorClasses: Uint8Array
  // LENGTH ZERO when the track names no color field: each rect's one-based
  // index into `colorValues.values`, 0 where no field value paints it.
  rectColorValues: Uint32Array
  // LENGTH ZERO when this region emits no `below` subfeature labels. The main
  // thread adds `count × labelFontPx` after the compact scale, because the row
  // height is the mode's label font size and the worker is mode-agnostic.
  rectLabelRows: Uint16Array
  // LENGTH ZERO when this region stacks no gene. `ROOT_CHILD_ORDINAL` marks the
  // root feature's own primitives, which no trim may drop.
  rectChildOrdinals: Uint16Array

  linePositions: Uint32Array
  lineYs: Float32Array
  lineColors: Uint32Array
  lineHeights: Float32Array
  lineDirections: Int8Array
  lineColorClasses: Uint8Array
  lineLabelRows: Uint16Array
  lineChildOrdinals: Uint16Array

  arrowXs: Uint32Array
  arrowYs: Float32Array
  // Box height each arrow comes off, which caps its head (`arrowHeadHalfHeightPx`)
  // so a 3px body does not carry a marker taller than itself.
  arrowHeights: Float32Array
  // Carried as bp because the worker never sees bpPerPx; both renderers drop
  // the arrow below its width gate on screen.
  arrowWidthsBp: Uint32Array
  // 1 for an arrow off a gene, which takes the lower gate (`arrowDraws`).
  arrowGene: Uint8Array
  arrowDirections: Int8Array
  arrowColors: Uint32Array
  arrowColorClasses: Uint8Array
  arrowLabelRows: Uint16Array
  arrowChildOrdinals: Uint16Array

  flatbushItems: FlatbushItem[]
  subfeatureInfos: SubfeatureInfo[]

  rectFeatureIndices: Uint32Array
  lineFeatureIndices: Uint32Array
  arrowFeatureIndices: Uint32Array

  floatingLabelsData: FloatingLabelsDataMap

  // Only ever an over-estimate on the main thread.
  labelKinds: LabelKinds

  aminoAcidOverlay?: AminoAcidOverlayItem[]

  // Undefined unless the track names a color field. The scale is the main
  // thread's, which paints each value and derives the key from `painted`.
  colorValues?: ColorValues

  featureCount: number

  // True when at least one gene in this region has >1 isoform, independent of
  // the current transcriptMode.
  hasMultiIsoformGenes: boolean

  // Index-estimated compressed bytes, undefined for adapters with no estimate.
  bytes?: number

  // The `filter` fields no fetched feature carries (`unreadFilterFields`).
  unreadFilterFields?: string[]
}

/**
 * Every packed primitive array above, selected by the `rect*` / `line*` /
 * `arrow*` naming convention the three primitives follow — a new attribute
 * joins `PackedPrimitives` and `RegionRenderData` by being named for its
 * primitive.
 */
type PrimitiveArrayKey = Extract<
  keyof FeatureDataResult,
  `rect${string}` | `line${string}` | `arrow${string}`
>

export type PackedPrimitives = Pick<FeatureDataResult, PrimitiveArrayKey>

/**
 * What a renderer backend draws one region from. The four excluded families are
 * main-thread inputs; the class lanes in particular must not be reachable here,
 * or a renderer could draw from the unresolved zero the worker shipped.
 * `outlineColor` is the one field no worker packs: the feature display's is
 * display-wide and rides in its render state, and a display building glyph
 * data of its own (multi-way synteny) stamps the cell's.
 */
export type RegionRenderData = Pick<
  FeatureDataResult,
  Exclude<
    PrimitiveArrayKey,
    | `${string}FeatureIndices`
    | `${string}LabelRows`
    | `${string}ColorClasses`
    | `${string}ColorValues`
    | `${string}ChildOrdinals`
  >
> & { outlineColor?: number }

export type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'

export type RenderFeatureDataResult = FeatureDataResult | RegionTooLargeResult

export interface AminoAcidOverlayItem {
  labelRowsAbove?: number
  childOrdinal?: number
  startBp: number
  endBp: number
  aminoAcid: string
  proteinIndex: number
  topPx: number
  heightPx: number
  isStopOrNonTriplet: boolean
  isTranslExcept: boolean
  flatbushIdx: number
}

// Raw spans only; the c./n. arithmetic is main-thread (transcriptPosition.ts).
export interface TranscriptCoords {
  // exons in TRANSCRIPTION order, flattened [start,end,…] — on the - strand the
  // highest-coordinate exon comes first, so it is exon 1
  exons: number[]
  strand: number
  // genomic [start, end) of the coding extent; absent for a non-coding
  // transcript, which is numbered `n.` from its first transcribed base
  coding?: [number, number]
  // an mRNA with no CDS of its own, which codes all the same: its exons are
  // numbered and its bases are not
  codesElsewhere?: true
}

export interface HitItemBase {
  featureId: string
  type: string | undefined
  startBp: number
  endBp: number
  topPx: number
  bottomPx: number
  // Rides on the shared base so a nested transcript carries it on its
  // SubfeatureInfo and a standalone one on its FlatbushItem.
  transcript?: TranscriptCoords
}

/**
 * The color field's distinct values in one region, as text. `painted` lists
 * each value a box carries with the section its record files under, up to
 * `MAX_LEGEND_CANDIDATES`: `rowIndex` indexes `rows`.
 */
export interface ColorValues extends FieldColorValues {
  rows: SectionStamp[]
}

// What a record's section is read off.
export type SectionStamp = Pick<FlatbushItem, 'strand' | 'groupKey'>

export interface FlatbushItem extends HitItemBase {
  kind: 'feature'
  // The feature's own span, set where `startBp`/`endBp`, which cover the
  // transcripts drawn, are not it.
  wholeSpan?: [number, number]
  // Total `below` label rows stacked inside this feature. The gene's own row
  // grows by them in `bodyHeightPx`, the one derivation both the fit probe and
  // the committed pack read.
  labelRows?: number
  featureHeightPx: number
  tooltip: string
  name?: string
  // The description label's full text, for the tooltip; absent when the
  // `mouseover` slot is overridden, since that text replaces the default.
  description?: string
  strand?: number
  // Set when `arrows.show` is off: the strand stays for a strand facet, but
  // no arrow draws, so layout and hit-testing reserve and reach none.
  hideArrow?: boolean
  // The feature's value of `facetField`, '' when it carries none; absent
  // unless a facet other than strand asked for it.
  groupKey?: string
  densityFade: boolean
  // A type the gene category (the `geneLike` filter field) counts, whose name claims the
  // fit height first.
  // Absent in fixtures predating the field.
  gene?: boolean
  // Whether "Collapse introns..." has a gap to close here. Decided in the worker
  // because only the worker holds the whole feature: on the main thread an
  // isoform the trim dropped and an exon the glyph leaves undrawn look
  // like a feature that never had them. Absent in fixtures predating the field.
  collapsibleIntrons?: boolean
  // Present on a gene stacking more than one child.
  isoformStack?: IsoformStack
  // Set by the main-thread layout on each mark of a pile folded onto one row
  // with one name: how many marks the pile holds, and whether this mark's own
  // name was one the fold left undrawn.
  pileSize?: number
  foldedName?: boolean
}

// Never an isoform slot, so a trim always keeps the primitives carrying it.
// 0xFFFF because the ordinals ship as a Uint16Array.
export const ROOT_CHILD_ORDINAL = 0xffff

export interface IsoformStackChild {
  featureId: string
  ordinal: number
  // false for a decoration beside the isoforms (an NCBI source record, a
  // `biological_region`), which a trim always keeps
  isoform: boolean
  // Position in the gene's ranking (curated tag, coding, protein length), and
  // Infinity for a decoration. Not the drawn order — the stack sorts by
  // (canonical, coding) alone.
  rank: number
  // gene-local, before the main thread's compact scale and its label rows
  yPx: number
  heightPx: number
  labelRows: number
  startBp: number
  endBp: number
}

// What a gene's stack costs and what it is made of, so the fit ladder can price
// the gene at any isoform count without re-running the worker's layout.
export interface IsoformStack {
  // every isoform the gene HAS, whatever was emitted
  isoformCount: number
  canonicalTag?: string
  // How many isoforms the worker's own collapse leaves, when it leaves fewer
  // than the gene has. A gene the user expanded ships every isoform, so this is
  // the only record of the count its "show fewer" badge goes back to.
  collapsedIsoformCount?: number
  // The gene's own resolved box height. What makes two rows touch is how tall
  // the boxes either side of the gap DRAW, which the renderer snaps from this.
  boxHeightPx: number
  children: IsoformStackChild[]
}

export interface SubfeatureInfo extends HitItemBase {
  kind: 'subfeature'
  labelRowsAbove?: number
  ownsLabelRow?: boolean
  parentFeatureId: string
  displayLabel?: string
  childOrdinal?: number
}

// How far everything drawn in one row of a stacked feature reaches, and the
// width of the row's own label. `bottomPx` counts from the feature's top.
export interface StackRow {
  minX: number
  maxX: number
  bottomPx: number
  textWidth: number
  // Its label takes a line of its own under the row, not drawn over it.
  namedBelow?: boolean
}

export interface FeatureLabelData {
  featureId: string
  labelRowsAbove?: number
  // Label rows this entry CONTAINS. The name label hangs off `topY +
  // featureHeight`, so without the same term the hit box lands that many rows
  // up, inside its own stack.
  labelRows?: number
  // Written by the main thread's layout for a feature drawn on several rows.
  stackRows?: readonly StackRow[]
  minX: number
  maxX: number
  topY: number
  featureHeight: number
  nameLabel?: LabelItem
  descriptionLabel?: LabelItem
  // A label of its own rather than text folded into `nameLabel` because it is a
  // control: its own color, its own hit target, and its own width beside the
  // name's, which the packer adds to the name row they share.
  moreIsoformsLabel?: MoreIsoformsLabel
  parentFeatureId?: string
  sharesLabelRow?: boolean
  subfeatureLabel?: LabelItem & { isOverlay: boolean }
  childOrdinal?: number
}

// `hidden` and `expanded` are always there — the trim emits the badge only
// where it left an isoform out.
export type MoreIsoformsLabel = LabelItem & {
  hidden: number
  expanded: boolean
}

// A Map, not a Record. The label overlay walks this once per frame and every
// committed layout rebuilds it; an object with thousands of dynamically-added
// string keys is a V8 dictionary, measured 6x slower to walk at 60k features.
export type FloatingLabelsDataMap = Map<string, FeatureLabelData>

// A subfeature label is worker-baked, so "subfeature labels are switched on"
// says nothing about whether any exist — and a track of SNPs or repeats has
// none, the dense case where walking every feature to find out costs the most.
export interface LabelKinds {
  name: boolean
  description: boolean
  subfeature: boolean
}
