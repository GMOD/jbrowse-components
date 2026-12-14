import {
  HEIGHT_MULTIPLIERS,
  ROW_PADDING,
  labelFontSize,
} from '../RenderFeatureDataRPC/glyphs/glyphUtils.ts'

import type { Compactness } from '../RenderFeatureDataRPC/renderConfig.ts'
import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { FeatureFacet } from './facet.ts'

// A leaf module: the pack, the probes and the memo all take these, so it can
// depend on none of them.

export type LabelDecimation = 'all' | 'fitWidth'

// `regionKey`, the bounds and the flip ride on the region, not in a parallel
// map: grouping is by the key, the packer cuts the bp between the bounds and
// packs label overhang toward the flip, and reading them off the region makes
// a missing one a type error instead of a silent mis-stack.
export type LayoutRegionData = FeatureDataResult & {
  regionKey: string
  regionStart: number
  regionEnd: number
  reversed: boolean
}

// The assembly is part of the key: two displayed regions can spell one refName
// on different assemblies, and grouped together their absolute bp coordinates
// stack against each other.
export function layoutRegionKey(region: {
  assemblyName: string
  refName: string
}) {
  return `${region.assemblyName}:${region.refName}`
}

export interface LayoutInputs {
  bpPerPx: number
  showLabels: boolean
  showDescriptions: boolean
  compactness: Compactness
  // Every feature on one row, at `compactness`'s body height and padding.
  collapsed: boolean
  // Inserted first into the greedy packer, and the always-keep set for
  // `fitWidth` label decimation.
  pinnedFeatureIds: ReadonlySet<string>
  labelDecimation?: LabelDecimation
  labelRoomFactor?: number
  // Gene names' own factor; absent, `labelRoomFactor` decimates them too.
  geneLabelRoomFactor?: number
  // Names kept whatever the factors say, packed in their usual order, unlike
  // the pinned.
  keptNameIds?: ReadonlySet<string>
  // Drops every name but genes' and the pinned, whatever the decimation.
  geneNamesOnly?: boolean
  maxIsoformsPerGene?: number
  expandedGeneIds?: ReadonlySet<string>
  // Packs one section per facet value, stacked in `facetOrder` with a chip row
  // above each. Read off the hit items, so no refetch.
  facet?: FeatureFacet
  // The px above each section's first row; absent, a chip's height.
  sectionHeadPx?: number
  // A hidden section's features leave the pack. Keys mean nothing outside the
  // grouping that issued them, so the set is dropped when it changes.
  hiddenGroupKeys?: ReadonlySet<string>
  // The worker counts these rows and the main thread spends them at
  // `labelFontPx`, which is what makes this a layout input rather than a
  // refetch.
  dropBelowLabelRows?: boolean
  // The fit ladder's labels-first squeeze: bodies and padding shrink, label
  // rows keep their font size.
  bodyScale?: number
  // The depth a pile of sub-pixel boxes folds at; absent, ADR-037's bar.
  densityCollapseDepth?: number
}

// Three passes need this exact term, the pack, the trim's re-derivation and
// the height scale; split, a fitted track measures a labeled gene shorter
// than it draws.
export function bodyHeightPx(
  heightPx: number,
  labelRows: number | undefined,
  multiplier: number,
  labelFontPx: number,
) {
  return heightPx * multiplier + (labelRows ?? 0) * labelFontPx
}

// One helper, so the committed layout and the height probe cannot derive them
// differently.
export interface RowMetrics {
  heightMultiplier: number
  labelFontPx: number
  rowPadding: number
  singleRow: boolean
}

export function rowMetrics(
  inputs: Pick<
    LayoutInputs,
    'compactness' | 'collapsed' | 'dropBelowLabelRows' | 'bodyScale'
  >,
): RowMetrics {
  const { compactness, bodyScale = 1 } = inputs
  return {
    heightMultiplier: HEIGHT_MULTIPLIERS[compactness] * bodyScale,
    // Zero at the `bare` rung, which spends the counted `below` rows at no
    // height.
    labelFontPx: inputs.dropBelowLabelRows ? 0 : labelFontSize(compactness),
    rowPadding: ROW_PADDING[compactness] * bodyScale,
    singleRow: inputs.collapsed,
  }
}

export type LabelRoomFactors = Required<Pick<LayoutInputs, 'labelRoomFactor'>> &
  Pick<LayoutInputs, 'geneLabelRoomFactor' | 'keptNameIds'>

export type LabelRoomFactorFreeInputs = Omit<
  LayoutInputs,
  keyof LabelRoomFactors
>

export type IsoformCountFreeInputs = Omit<LayoutInputs, 'maxIsoformsPerGene'>

// What `prepareRefPack` may read of the metrics: none of it scales with
// `bodyScale`, so one prep serves every body scale probed.
export type PrepMetrics = Pick<RowMetrics, 'labelFontPx' | 'singleRow'>

// What a fit solve turns between probes. Every key is present, so spread over
// a probe's inputs it overrides any stray value they carry.
export type PackKnobs = {
  [K in keyof LabelRoomFactors | 'maxIsoformsPerGene' | 'bodyScale']:
    | LayoutInputs[K]
    | undefined
}

// `prepareRefPack` takes this type, so one prep is valid for every knob value
// probed: the trim happens per count in `trimPreparedRef`, and the body
// heights per scale in the pack.
export type PackKnobFreeInputs = Omit<LayoutInputs, keyof PackKnobs>
