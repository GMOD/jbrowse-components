import Plugin from '@jbrowse/core/Plugin'

import AlignmentsFeatureWidgetF from './AlignmentsFeatureDetail/index.ts'
import AlignmentsTrackF from './AlignmentsTrack/index.ts'
import BamAdapterF from './BamAdapter/index.ts'
import BreakpointAlignmentsWidgetF from './BreakpointAlignmentsFeatureDetail/index.ts'
import CramAdapterF from './CramAdapter/index.ts'
import HtsgetBamAdapterF from './HtsgetBamAdapter/index.ts'
import LinearAlignmentsDisplayF from './LinearAlignmentsDisplay/index.ts'
import PileupDataRPCMethodsF from './RenderAlignmentDataRPC/index.ts'
import SamAdapterF from './SamAdapter/index.ts'
import ConsensusSequenceF from './consensus/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class AlignmentsPlugin extends Plugin {
  name = 'AlignmentsPlugin'

  install(pluginManager: PluginManager) {
    for (const f of [
      CramAdapterF,
      BamAdapterF,
      SamAdapterF,
      AlignmentsTrackF,
      HtsgetBamAdapterF,
      PileupDataRPCMethodsF,
      LinearAlignmentsDisplayF,
      AlignmentsFeatureWidgetF,
      BreakpointAlignmentsWidgetF,
      ConsensusSequenceF,
    ]) {
      f(pluginManager)
    }
  }
}

// The state model factory is deliberately NOT re-exported here: a value edge
// from this barrel would keep the whole display model subgraph eager, which is
// the point of the lazy registration. It is reachable at
// '@jbrowse/plugin-alignments/LinearAlignmentsDisplay/stateModel'.
export { alignmentsColorConfigSchema } from './LinearAlignmentsDisplay/alignmentsColorConfigSchema.ts'
export { alignmentsSortConfigSchema } from './LinearAlignmentsDisplay/alignmentsSortConfigSchema.ts'
export { pileupConfigSchema } from './LinearAlignmentsDisplay/pileupConfigSchema.ts'
export { ALIGNMENTS_FIELD_PRESETS } from './shared/alignmentsColor.ts'
export {
  baseLinearAlignmentsDisplayConfigSchema,
  linearAlignmentsDisplayConfigSchemaFactory,
} from './LinearAlignmentsDisplay/index.ts'
export type {
  AlignmentLane,
  LaneSection,
} from './LinearAlignmentsDisplay/lanes.ts'
export type {
  AlignmentsContextMenuInfo,
  LinearAlignmentsDisplayModel,
} from './LinearAlignmentsDisplay/model.ts'
export { isLinearAlignmentsDisplay } from './LinearAlignmentsDisplay/isLinearAlignmentsDisplay.ts'
export type { BandChipRow } from './LinearAlignmentsDisplay/bandChips.ts'
export type { ReadHit } from './LinearAlignmentsDisplay/readLookup.ts'
export type { QualitySpan } from './LinearAlignmentsDisplay/qualitySpans.ts'
export type { GroupConnectors } from './features/linkedReads/computeOverlay.ts'
// The fixed read-height presets, exported so a caller that writes `featureHeight`
// without going through the menu can use the same three numbers. @jbrowse/img
// pins its own copy against this one's literal types, so the two cannot drift.
export { COMPACTNESS_PRESETS } from './LinearAlignmentsDisplay/menus/compactnessPresets.ts'
export {
  collapseSectionsItems,
  copyFeatureInfo,
  getColorByMenuItem,
  getFeatureHeightMenuItem,
  getFiltersMenuItems,
  getReadsColorByMenuItem,
  getTrackSizingItems,
  getHitMenuItems,
  getSortMenuItem,
  groupByRadioMenuItem,
  hiddenGroupsItems,
  sectionOrderResetItems,
  withContextMenuFeature,
} from './LinearAlignmentsDisplay/menus/index.ts'
export type {
  CollapseSectionsModel,
  HiddenGroupsModel,
} from './LinearAlignmentsDisplay/menus/index.ts'
export { queueReadVsRefDialog } from './ReadVsRefDialog/index.ts'
export type { ReadVsRefLaunchArgs } from './ReadVsRefDialog/index.ts'
export { colorFieldOptions } from './shared/colorFieldOptions.ts'
export type { ColorFieldOption } from './shared/colorFieldOptions.ts'
export { pickFacetOptions } from './shared/groupFeatures.ts'
export type { FacetOnlyDimension, ReadDimension } from './shared/types.ts'

// Types that appear in the inferred shape of the exported display model. They
// have to be reachable from this entry or tsc names them by source path in
// consumers' .d.ts — see scripts/check-declaration-leaks.ts.
export type { ArcsUploadData } from './features/arcs/types.ts'
export type { CrossRegionArc } from './features/arcs/arcTypes.ts'
export type {
  ArcCollection,
  ArcsByGroupResult,
} from './features/arcs/compute.ts'
export type { ArcBandFeed } from './features/arcs/bandFeed.ts'
export type { JunctionsBandFeed } from './features/junctions/bandFeed.ts'
export type { ConnectorFeed } from './features/linkedReads/connectorFeed.ts'
export type {
  MismatchOpacityField,
  QualityOpacity,
} from './features/mismatch/qualityOpacity.ts'
export type {
  ConnectorStyle,
  ConnectorStyler,
} from './features/linkedReads/connectorStyle.ts'
export type { JunctionLabel } from './features/junctions/labelLayout.ts'
export type { LinkedPair } from './features/linkedReads/compute.ts'
export type { MergedJunction } from './features/junctions/junctions.ts'
export type {
  HoveredJunction,
  LaneJunction,
} from './features/junctions/supportingReads.ts'
export type { ReadSlot } from './shared/readSlot.ts'
export type { ReadColorCategory } from './LinearAlignmentsDisplay/colorUtils.ts'
export type { ArcCategory } from './shaders/palettes.ts'
export type { ArcHighlight } from './LinearAlignmentsDisplay/components/arcHitTest.ts'
export type { VisibleLabel } from './LinearAlignmentsDisplay/components/computeVisibleLabels.ts'
export type { ContextMenuHit } from './LinearAlignmentsDisplay/components/hitTestPipeline.ts'
export type { ScrollModel } from './LinearAlignmentsDisplay/components/sectionScreen.ts'
export type { TooltipPayload } from './LinearAlignmentsDisplay/components/tooltipUtils.ts'
export type {
  AlignmentsUnit,
  ReadConnectionsMode,
  JunctionsPlacement,
} from './LinearAlignmentsDisplay/constants.ts'
// The shared "this display hides no lane" set, the identity `hiddenGroups`
// returns while nothing is hidden.
export { NO_HIDDEN_GROUPS } from './LinearAlignmentsDisplay/groupedDataMaps.ts'
export type {
  GroupId,
  ReadIdIndex,
  ReadIdIndexMap,
} from './LinearAlignmentsDisplay/groupedDataMaps.ts'
export type {
  ColoredByGroup,
  LaidOutByGroup,
} from './LinearAlignmentsDisplay/groupLayout.ts'
export type {
  AlignmentsRenderingBackend,
  SectionRender,
  SectionSource,
} from './LinearAlignmentsDisplay/renderers/rendererTypes.ts'
export type {
  LaneBandHeights,
  LaneBandsSettings,
  Section,
  SectionsLayout,
} from './LinearAlignmentsDisplay/sectionLayout.ts'
export type { ColorPalette } from './shaders/colors.ts'
// The synteny view makes this request, and its built types reach the registry
// entry only through this export
export type { GetFeatureDetailsArgs } from './RenderAlignmentDataRPC/GetFeatureDetails.ts'
export type {
  ChainFields,
  ChainedPileupData,
  GroupedAlignmentsResult,
  PileupDataResult,
  RowCap,
  RowCapSource,
  WorkerPileupData,
} from './RenderAlignmentDataRPC/types.ts'
export type { ChainedByGroup } from './LinearAlignmentsDisplay/chainFields.ts'
export type {
  AlignmentsHover,
  HoverCoverageBand,
} from './LinearAlignmentsDisplay/hoverState.ts'
export { SORT_FIELDS } from './shared/types.ts'
export type {
  ColumnSortField,
  LayoutOrder,
  SortSetting,
} from './shared/types.ts'
export type {
  BakedColorScale,
  NumericExtent,
} from './LinearAlignmentsDisplay/bakedColorScale.ts'
export type {
  AlignmentsColorSetting,
  DeclaredReadLabels,
} from './shared/alignmentsColor.ts'
export type {
  CategoryFilter,
  BaseLayer,
  ColorFieldKind,
  Facet,
  BasesFilter,
  BasesPatch,
  ConnectionFilter,
  JunctionFilter,
  JunctionFilterPatch,
  SortColumn,
  TagColorScale,
  WorkerFacet,
} from './shared/types.ts'
export type { ReadCategoryKey } from './shared/readCategoryFilters.ts'
