export {
  bpToCumBp,
  buildBpRegionIndex,
  cumBpAtGenomicCoord,
  cumBpInEntry,
  findRegionEntries,
  findRegionEntry,
  regionsCumBpSpan,
} from './bpRegionIndex.ts'
export type {
  BpIndexViewSnap,
  BpRegionIndex,
  CumBpSpan,
  RegionIndexEntry,
} from './bpRegionIndex.ts'
export {
  mcscanBlocksTypes,
  mcscanTypes,
  pairwiseTypes,
  syntenyTypes,
} from './syntenyTypes.ts'
export { clampBlockToRegions } from './clampBlockToRegions.ts'
export { placeBlockInRegions } from './placeBlockInRegions.ts'
export type { PlacedBlock } from './placeBlockInRegions.ts'
export {
  createPlacementLanes,
  instanceLanesOf,
  instancePlacements,
} from './placementLanes.ts'
export type { InstanceLanes, PlacementLanes } from './placementLanes.ts'
export {
  declaredAnchorColorOf,
  declaredLanes,
  declaredLanesOf,
} from './declaredLanes.ts'
export type { DeclaredLane } from './declaredLanes.ts'
export {
  clipSyntenyFeature,
  splitSyntenyFeatureAtGaps,
} from './clipSyntenyFeature.ts'
export type { ClippedSyntenyFeature } from './clipSyntenyFeature.ts'
export {
  getAlignmentOps,
  getCigar,
  getCoarseCigar,
  hasAlignmentString,
} from './featureAlignmentOps.ts'
export type { ClampedBlock } from './clampBlockToRegions.ts'
export { UNNAMED, makeStringDict, unnamedNameId } from './stringDict.ts'
export type { StringDict } from './stringDict.ts'
export {
  PAN_BUFFER_PX,
  fetchWindowPx,
  regionsBetweenPx,
  rowFetchRegions,
  syntenyPanBufferPx,
} from './syntenyFetchWindow.ts'
export { fetchWindowSignature, regionSignature } from './regionSignature.ts'
export { bucketBpPerPx } from './bpPerPxBucket.ts'
export {
  coarseWalkIsApproximate,
  effectiveCoarseThreshold,
  getCoarseBpPerPxThreshold,
  lodMenuItems,
  lodTierAt,
  readLodTierInfo,
  resolveLodTier,
  trackHasLodTiers,
} from './lodTier.ts'
export type {
  ComparativeTrackModel,
  LodMode,
  LodTier,
  LodTierInfo,
} from './lodTier.ts'
export {
  LodTierInfoMixin,
  installLodTierInfoFetch,
} from './LodTierInfoMixin.ts'
export type { LodTierInfoHost } from './LodTierInfoMixin.ts'
export type { ComparativeOptions } from './comparativeOptions.ts'
export { extractAlignmentData } from './extractAlignmentData.ts'
// Promoted to core (a pure signature compare, no synteny deps); re-exported here
// so the comparative-view consumers keep importing it from @jbrowse/synteny-core.
export { isDataCurrent } from '@jbrowse/core/util'
// Promoted to core: a third surface owner needed it (the breakpoint split
// view's overlay), and its model is eager, so reaching it through this barrel
// would have dragged the chunk behind these components onto every page.
export { installClearHoverOnSurfaceMove } from '@jbrowse/core/util/installClearHoverOnSurfaceMove'
export { installAssemblySwapCheck } from './detectSwappedAssemblies.ts'
// Promoted to core (depends only on core); re-exported here so the
// comparative-view consumers keep importing it from @jbrowse/synteny-core.
export { type ActiveFetch, createAbortRotation } from '@jbrowse/core/util'
export {
  getAdapterToCanonicalRefNameMap,
  renameRegionsForAdapter,
} from './renameRegionsForAdapter.ts'
export { regionsInAdapterNamespace } from './regionsInAdapterNamespace.ts'
export { renameDictLane } from './renameDictLane.ts'
export {
  SYNTENY_LANES,
  canonicalizeSyntenyDictLanes,
  packSyntenyLanes,
  syntenyLaneFields,
} from './syntenyLaneSchema.ts'
export type {
  SyntenyDictLaneName,
  SyntenyLane,
  SyntenyLaneSpec,
  SyntenyListLaneName,
  SyntenyNumericLaneName,
} from './syntenyLaneSchema.ts'
export type { SyntenyFeatureLanes } from './syntenyFeatureLanes.generated.ts'
export { carriedTrack } from './carriedTrack.ts'
export { inlineTrackConf, launchTrackEntries } from './launchTrackEntries.ts'
export { getCanonicalRefNameFn } from './getCanonicalRefNameFn.ts'
export { installComparativeFetchAutorun } from './installComparativeFetchAutorun.ts'
export {
  releaseTemporaryAssemblies,
  removeUnshownTemporaryAssembly,
} from './releaseTemporaryAssemblies.ts'
export type { ComparativeFetchContext } from './installComparativeFetchAutorun.ts'
// Types only. `executeDiagonalize` itself is deliberately NOT exported here:
// `runDiagonalize` reaches it through a dynamic import, and a static export
// beside that is how the deferral gets silently undone — a bundler that sees the
// module imported both ways puts it in the main chunk, which is the same trap
// packages/tree-sidebar/CLAUDE.md prices at 608KB vs 539KB. Call
// runDiagonalize.
export type {
  DiagonalizeAdapterSpec,
  DiagonalizeArgs,
  DiagonalizeExecuteArgs,
} from './executeDiagonalize.ts'
export { runDiagonalize } from './runDiagonalize.ts'
export { prepareDiagonalizeAdapters } from './prepareDiagonalizeAdapter.ts'
export {
  LEGEND_CHIP_ALPHA_FLOOR,
  blendOverGround,
  colorSchemes,
  defaultCigarColors,
  getQueryColor,
  hashString,
  isInstanceInvisible,
  legendChipAlpha,
  legendChipColor,
  strandCigarColors,
} from './colorUtils.ts'
export type { ColorScheme } from './colorUtils.ts'
export { bandGroundColor, bandInk, bandPalette } from './bandGround.ts'
export { assignTrackColors, syntenyTrackPalette } from './trackColors.ts'
export {
  TrackColorsMixin,
  orderAttributeLabels,
  widenAttributeRanges,
} from './TrackColorsMixin.ts'
export {
  SyntenyColorsMixin,
  carriedSyntenySettings,
} from './SyntenyColorsMixin.ts'
export type { SyntenyColorsModel } from './SyntenyColorsMixin.ts'
export {
  LIFTED_DISPLAY_KEYS,
  LIFTED_VIEW_KEYS,
  liftSyntenyViewSettings,
} from './liftSyntenyViewSettings.ts'
export { SyntenyViewMixin } from './SyntenyViewMixin.ts'
export {
  filterMenuItem,
  identityFadeMenuItem,
  opacityMenuItem,
  reorderChromosomesMenuItem,
} from './settingsMenuItems.ts'
export { trackSubMenuItem } from './trackSubMenuItem.ts'
export type { MenuTrack } from './trackSubMenuItem.ts'
export {
  FADE_AUTO_MIN_FEATURES,
  FADE_WIDE_BLOCK_PX,
  WIDTH_FADE_FLOOR,
  autoFadeWidthOf,
  cappedMeanWidthPx,
  fadesThinAt,
} from './fadeThin.ts'
export {
  floorZoom,
  isUntangled,
  noShortFloor,
  shortFloorOf,
  wholePicks,
  widerEndPx,
  withShortFloor,
} from './declutter.ts'
export { default as RibbonNotes } from './RibbonNotes.tsx'
export type { AxisSpans, ShortFloor } from './declutter.ts'
export { SyntenyFadeMixin, installAutoFadeLatch } from './SyntenyFadeMixin.ts'
export type { SyntenyFadeModel } from './SyntenyFadeMixin.ts'
export { syntenyRenderConfigSchema } from './syntenyRenderConfigSchema.ts'
export { syntenyDataConfigSchema } from './syntenyDataConfigSchema.ts'
export {
  indelsDrawingOf,
  indelsOfDrawing,
  syntenyIndelsConfigSchema,
} from './syntenyIndelsConfigSchema.ts'
export type { IndelsArg, IndelsDrawing } from './syntenyIndelsConfigSchema.ts'
export type { ColorableTrack, PalettableTrack } from './trackColors.ts'
export { colorByMenuItems } from './colorByMenuItems.tsx'
export { colorByMenuTargetFor } from './colorByMenuTarget.ts'
export type {
  ColorByMenuTarget,
  ColorByMenuTrack,
  TrackColorsModel,
} from './colorByMenuTarget.ts'
export {
  SYNTENY_COLOR_SCALES,
  SYNTENY_VIEW_FIELDS,
  syntenyColorConfigSchema,
  syntenyColorLegendSlots,
  syntenyColorScaleSlots,
} from './syntenyColorConfigSchema.ts'
export { syntenyEncodingConfigSchema } from './syntenyEncodingConfigSchema.ts'
export type {
  SyntenyColorScale,
  SyntenyColorSnapshot,
} from './syntenyColorConfigSchema.ts'
export { SyntenyFilterMixin } from './SyntenyFilterMixin.ts'
export { hidesUnlabelled, withHideUnlabelled } from './hideUnlabelledFilter.ts'
export {
  RIBBON_INTERPOLATIONS,
  syntenyMarkConfigSchema,
} from './syntenyMarkConfigSchema.ts'
export { syntenyCoordConfigSchema } from './syntenyCoordConfigSchema.ts'
export type { RibbonInterpolation } from './syntenyMarkConfigSchema.ts'
export {
  comparativeFilter,
  comparativeLaneOf,
  unreadFilterFields,
  unreadFilterWarnings,
} from './filterLanes.ts'
export type { FilterExtras } from './filterLanes.ts'
export {
  SYNTENY_OPACITY_SCALES,
  opacitySnapshotOf,
  syntenyOpacityConfigSchema,
} from './syntenyOpacityConfigSchema.ts'
export type {
  SyntenyOpacityScale,
  SyntenyOpacityScaleSnapshot,
  SyntenyOpacitySnapshot,
} from './syntenyOpacityConfigSchema.ts'
export {
  DEFAULT_NUMERIC_OPACITY_RANGE,
  createOpacityFunction,
  opacityFadeOf,
  opacityLevel,
  opacityMapsField,
  opacityRangeAt,
} from './opacityChannel.ts'
export { paintedField, syntenyColorFor } from './syntenyColorBy.ts'
// the palette button itself, not just the menu inside it — the two headers had a
// copy each and only one of them said which mode it was in
export { default as ColorBySelector } from './ColorBySelector.tsx'
export { default as ComparativeTooltip } from './ComparativeTooltip.tsx'
export {
  COLOR_COLUMN,
  PRESET_ATTRIBUTES,
  colorableColumns,
  createAttributeChannels,
  declaredAttributes,
  featureAttributeRanges,
  readAttribute,
  readChannelValue,
  writeAttribute,
  writeFeatureAttribute,
  writeFeatureChannels,
} from './attributeChannels.ts'
export type { AttributeChannel } from './attributeChannels.ts'
export { isMissingText, parseAttributeValue } from './attributeValue.ts'
export {
  attributeTooltipLines,
  featureAttributes,
  formatAttribute,
} from './attributeTooltipLines.ts'
export { blockAttributes, syntenyBlockLines } from './syntenyBlockLines.ts'
export { axisSpan, partialStretch } from './axisSpan.ts'
export type { SpanAxis } from './axisSpan.ts'
export type { SyntenyBlockSide } from './syntenyBlockLines.ts'
export { createBlockSideLanes } from './blockSideLanes.ts'
export type { BlockSideLanes } from './blockSideLanes.ts'
export { genesSharing } from './genesSharing.ts'
export type { LinkSides, OnAssembly, SharedGene } from './genesSharing.ts'
export {
  SYNTENY_FIELD_PRESETS,
  attributeOf,
  colorPaintOf,
  dnDsRatio,
  isAttributeLabels,
  isMeasureField,
  noStrandLevel,
  rampNorm,
  resolveCategoricalMode,
  resolveNumericMode,
  strandLevels,
} from './colorRamps.ts'
export type {
  AttributeLabels,
  AttributeRange,
  AttributeSpan,
  CategoricalMode,
  ContinuousMode,
  NumericMode,
  SyntenyColorPaint,
  SyntenyMeasureField,
  ThresholdMode,
} from './colorRamps.ts'
export {
  DEFAULT_RIBBON_COLOR,
  MISSING_VALUE_COLOR,
  UNLABELLED_COLOR,
  categoricalColor,
  createComparativeColorFunction,
  makeCategoricalColorFunction,
  makeContinuousColorFunction,
  makeNameColorFunction,
  makeNumericColorFunction,
  makeThresholdColorFunction,
  nameColorOf,
  paletteColorAt,
} from './colorFunctions.ts'
export type {
  ColorFunctionInputs,
  RefNameColor,
  RefNamePosition,
} from './colorFunctions.ts'
export { featureColorInputs } from './featureColorInputs.ts'
export { refNamePositionFor } from './colorFunctions.ts'
export {
  CIGAR_OP_D,
  CIGAR_OP_I,
  CIGAR_OP_N,
  NO_CIGAR_OPS,
  indelChips,
  chipEntries,
  colorByFallbackNote,
  colorByShortLabel,
  colorByScales,
  noValueScale,
  getColorBySwatch,
} from './colorLegend.ts'
export type {
  CigarOpMask,
  ColorBySwatchSpec,
  ColorChip,
  GradientStop,
} from './colorLegend.ts'
export type {
  SyntenyViewSharedCommands,
  SyntenyViewSharedInit,
} from './SyntenyViewInit.ts'
export { launchSyntenyView } from './launchSyntenyView.ts'
export { default as HelpTooltip } from './HelpTooltip.tsx'
export { default as DiagonalizeLoadingScreen } from './DiagonalizeLoadingScreen.tsx'
export { default as DiagonalizeDialog } from './DiagonalizeDialog.tsx'
export type {
  DiagonalizeRunOpts,
  DiagonalizeStats,
} from './diagonalizeTypes.ts'
export { withDiagonalizeProgress } from './withDiagonalizeProgress.ts'
export { DiagonalizeProgressMixin } from './DiagonalizeProgressMixin.ts'
export { ImportFormSyntenyMixin } from './ImportFormSyntenyMixin.ts'
export {
  ComparativeFetchMixin,
  swappedAssembliesWarning,
} from './ComparativeFetchMixin.ts'
export {
  comparativeDisplayPhase,
  comparativeSurfacePhase,
  comparativeSurfaceSettled,
  displaysSettled,
} from './comparativeReadiness.ts'
export type {
  ComparativeDisplayFetchState,
  ComparativeSurface,
} from './comparativeReadiness.ts'
export type { ComparativeWarning } from './ComparativeFetchMixin.ts'
// Warning rows named by the track that raised them, and the one report both
// views open over them — shared so a report cannot say different things
// depending on which comparative view you are in.
export { collectTrackWarnings } from './trackWarnings.ts'
export type { TrackWarning, WarningSource } from './trackWarnings.ts'
export { default as TrackWarningsButton } from './TrackWarningsButton.tsx'
// The fetch status both comparative views render, so a first load and a
// refetch look the same in each — see the components for the drift they end.
export { default as ComparativeFetchStatus } from './ComparativeFetchStatus.tsx'
export { default as ComparativeRefetchCorner } from './ComparativeRefetchCorner.tsx'
export type { ComparativeStatusModel } from './ComparativeFetchStatus.tsx'
export { COLOR_MODES, VALUE_MODES_LABEL } from './colorModes.ts'
export type { ColorModeSurface, SyntenyColorSurface } from './colorModes.ts'
export { SETTINGS_SURFACE_LABELS } from './settingsSurfaces.ts'
export { defaultSyntenyFileFormats } from './defaultSyntenyFileFormats.tsx'
export {
  connectedEndpoints,
  coversAssemblies,
  getConnectedAssemblies,
  getSyntenyTracks,
  isSyntenyTrack,
  pickSyntenyTrackId,
  sameAssemblySet,
} from './getSyntenyTracks.ts'
export {
  dotplotAxesFromRows,
  quickStartSyntenyTracks,
  syntenyTrackRows,
} from './syntenyTrackRows.ts'
export { default as ChromosomeFilter } from './ChromosomeFilter.tsx'
export { useChromosomeFilters } from './useChromosomeFilters.ts'
export {
  defaultImportFormRows,
  useImportFormRows,
} from './useImportFormRows.ts'
export type { ImportFormRows } from './useImportFormRows.ts'
export type { ChromosomeFilters } from './useChromosomeFilters.ts'
export { default as ImportFormModeToggle } from './ImportFormModeToggle.tsx'
export type { ImportFormMode } from './ImportFormModeToggle.tsx'
export { default as ImportFormModes } from './ImportFormModes.tsx'
export { default as LaunchFooter } from './LaunchFooter.tsx'
export { default as QuickStartPanel } from './QuickStartPanel.tsx'
export {
  QUICK_START_MIN_ROWS,
  applyQuickStartSelections,
  useQuickStartState,
} from './useQuickStartState.ts'
export { default as PreConfiguredSyntenyTrackSelect } from './PreConfiguredSyntenyTrackSelect.tsx'
export { planSyntenyChain } from './planSyntenyChain.ts'
export {
  resolveRowTrackAction,
  resolveSyntenyTrackActions,
} from './resolveRowTrackAction.ts'
export type { RowTrackAction } from './resolveRowTrackAction.ts'
export {
  blockedByUnfinishedUpload,
  syntenyPairStatuses,
} from './syntenyPairStatuses.ts'
export type { PairStatus } from './syntenyPairStatuses.ts'
// Promoted to core (any feature listing tracks wants it, not just synteny);
// re-exported here so the synteny/comparative consumers keep one import.
export { allSessionTracks } from '@jbrowse/core/util/tracks'
export { syntenyPairs } from './syntenyPairs.ts'
export {
  remapImportFormSelections,
  remapSelectionsToPairs,
} from './remapSelectionsToPairs.ts'
export { applySyntenyTrackSelections } from './applySyntenyTrackSelections.ts'
export { default as ImportFormSyntenyTrackPanel } from './ImportFormSyntenyTrackPanel.tsx'
export { default as NoSyntenyTrackMessage } from './NoSyntenyTrackMessage.tsx'
export { useImportFormSyntenyChoices } from './useImportFormSyntenyChoices.ts'
export type { ImportFormSyntenyChoices } from './useImportFormSyntenyChoices.ts'
export { default as ImportFormSyntenyChoiceRadioGroup } from './ImportFormSyntenyChoiceRadioGroup.tsx'
export { default as ImportFormOpenCustomTrack } from './ImportFormOpenCustomTrack.tsx'
export { default as ImportSyntenyOpenCustomTrack } from './ImportSyntenyOpenCustomTrack.tsx'
export { default as AnchorsSelector } from './AnchorsSelector.tsx'
export { default as PifGzSelector } from './PifGzSelector.tsx'
export { default as StandardFormatSelector } from './StandardFormatSelector.tsx'
export { default as SwapAssemblies } from './SwapAssemblies.tsx'
export type {
  ImportFormSyntenyModel,
  ImportFormSyntenyTrack,
  AnchorsSelectorProps,
  PifGzSelectorProps,
  SelectorProps,
  SyntenyFileFormatOption,
  SyntenyImportFormOption,
  SyntenyImportFormOptionProps,
} from './SelectorTypes.ts'
export { default as SyntenyFeature } from './SyntenyFeature.ts'
export { clipFeatureToRegion } from './clipFeatureToRegion.ts'
export { getMate, getRecordName } from './syntenyMate.ts'
export type { SyntenyMate } from './syntenyMate.ts'
export { DEFAULT_MIN_ALIGNMENT_LENGTH } from './minLengthRange.ts'
export {
  axesNamePositionFor,
  axisNamePosition,
  comparativeAxis,
  comparativeFrame,
  comparativeLegend,
  comparativeViewSettings,
  drawnRows,
  locateCum,
  locateSpan,
  positionIn,
  unpack,
  viewColorSettings,
} from './comparativeTables.ts'
export type {
  AxisArgs,
  AxisRegionArgs,
  ColorArg,
  ComparativeAxis,
  FilterArg,
  OpacityArg,
  ViewColorSettings,
  ViewParts,
} from './comparativeTables.ts'
export { PICKED_OUT_REST, leftGreyOf, pickIn } from './pickOut.ts'
export type { NameField, PickLane, PickableGenome } from './pickOut.ts'
export { pickOutMenuItem, pickOutMenuItems } from './pickOutMenuItems.ts'
