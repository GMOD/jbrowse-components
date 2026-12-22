// The feature pipeline as pure functions, for a display drawing these records
// in a band of its own (the variant display's `records`): build,
// pack, fit, paint and pick, the same calls LinearBasicDisplay makes, the
// density gate it refuses a dense window with and its record menu rows. Its own
// entry rather than the barrel, so the layout and fit modules load with the
// consuming display's lazy model and not at plugin install.
export { buildFeatureRenderData } from './RenderFeatureDataRPC/buildFeatureRenderData.ts'
export { GENE_GLYPH_DEFAULTS } from './RenderFeatureDataRPC/renderConfig.ts'
export {
  layoutRegionFields,
  layoutRegionKey,
} from './LinearBasicDisplay/layoutInputs.ts'
export { labelFontSize } from './RenderFeatureDataRPC/glyphs/glyphUtils.ts'
export { hostFeatureBand } from './LinearBasicDisplay/featureBandViews.ts'
export {
  countTruncatedFeatures,
  createMembershipMemo,
  featureIdsTouchingBlocks,
  maxBottom,
} from './LinearBasicDisplay/layoutQueries.ts'
export { isPlacedRow } from './LinearBasicDisplay/rowPlacement.ts'
export { labelVisibility } from './LinearBasicDisplay/showLabelsMode.ts'
export { DEFAULT_TOOLTIP } from './RenderFeatureDataRPC/featureTooltip.ts'
export { truncateLabel } from './RenderFeatureDataRPC/util.ts'
export {
  FEATURE_DESCRIPTION_FIELD,
  FEATURE_NAME_FIELD,
} from './RenderFeatureDataRPC/featureNameField.ts'
export {
  hiddenSectionFeatureIds,
  hiddenSectionTest,
  knownSections,
  sectionHeadPxOn,
} from './LinearBasicDisplay/facet.ts'
export {
  featureHeightMenuItem,
  labelCheckboxItems,
  trackSizingItems,
} from './LinearBasicDisplay/trackMenus.ts'
export { MIN_GROW_HEIGHT } from './LinearBasicDisplay/heightViews.ts'
export { createFeatureDetailsOpener } from './shared/openFeatureDetails.ts'
export {
  featureHighlightMenuItems,
  featureRecordMenuItems,
} from './LinearBasicDisplay/featureContextMenu.ts'
export {
  FeatureHighlightModel,
  resolveFeatureHighlights,
} from './LinearBasicDisplay/featureHighlight.ts'
export { featureHighlightListActions } from './LinearBasicDisplay/featureHighlightViews.ts'
export { default as FeatureGateMixin } from './shared/FeatureGateMixin.ts'
export {
  paintFeatureBand,
  paintFeatureBandGlyphs,
  paintFeatureBandLabels,
  paintPlacedBandLabels,
} from './LinearBasicDisplay/components/paintFeatureBand.ts'
export {
  labelCullBand,
  labelScrollBucket,
  placeDisplayLabels,
} from './LinearBasicDisplay/components/labelPositioning.ts'
export { htmlToPlainText } from './LinearBasicDisplay/components/hoverReadout.ts'
export {
  drawnLabelTexts,
  featureHighlightInk,
  featuresNamedInk,
} from './LinearBasicDisplay/featureHighlightInk.ts'
export { performMultiRegionHitDetection } from './LinearBasicDisplay/components/hitTesting.ts'

export type { FeatureBandHost } from './LinearBasicDisplay/featureBandViews.ts'
export type { FeatureMenuHit } from './LinearBasicDisplay/featureContextMenu.ts'
export type { ResolvedHighlights } from './LinearBasicDisplay/featureHighlight.ts'
export type { RegionGateMeasurement } from './shared/FeatureGateMixin.ts'
export type { FitStage } from './LinearBasicDisplay/fitLadder.ts'
export type {
  FeatureFacet,
  FeatureGroupSection,
} from './LinearBasicDisplay/facet.ts'
export type {
  LabelPlacementContext,
  PlacedFeatureLabels,
} from './LinearBasicDisplay/components/labelPositioning.ts'
export type {
  FeatureInkHost,
  FeatureMatch,
  RegionInstanceIndex,
} from './LinearBasicDisplay/featureHighlightInk.ts'
export type { HitFeatureResult } from './LinearBasicDisplay/components/hitTesting.ts'
export type { LayoutRegionData } from './LinearBasicDisplay/layoutInputs.ts'
export type {
  Compactness,
  DisplayConfig,
} from './RenderFeatureDataRPC/renderConfig.ts'
export type { FeatureDataResult } from './RenderFeatureDataRPC/rpcTypes.ts'
