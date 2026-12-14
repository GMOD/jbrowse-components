export {
  retiredAxisSpellings,
  retiredScaleSpellings,
  valueScaleOf,
} from './retiredYScale.ts'
export { ungroupedAutoscaleViews } from './autoscaleGroup.ts'
export { yChannelSchema } from './yChannelConfigSchema.ts'
export { yEncodingSchema } from './yEncodingConfigSchema.ts'
export { yFieldChannelSchema } from './yFieldChannelConfigSchema.ts'
export type {
  ValueScaleRuleConfig,
  YChannelConfigSchema,
} from './yChannelConfigSchema.ts'
export type { YFieldChannelConfigSchema } from './yFieldChannelConfigSchema.ts'
export type { YScaleOptions } from './yScaleConfigSchema.ts'
export type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'

export { getNiceDomain, getNiceScale, getScale } from './scale.ts'
export type { ScaleOpts } from './scale.ts'
export { toP } from './formatNumber.ts'

export {
  SCALE_TYPE_LINEAR,
  SCALE_TYPE_LOG,
  SCALE_TYPE_SYMLOG,
  makeScoreNormalizer,
  resolveSymlogConstant,
} from './normalize.ts'

export {
  autoscaleDomainFromSpans,
  autoscaleDomainFromStats,
  computeScoreStats,
  computeSpanStats,
  datasetSpan,
  getEffectiveScores,
} from './autoscale.ts'
export type {
  Dataset,
  FeatureArrays,
  ScoreSpan,
  ScoreStats,
} from './autoscale.ts'

// The y-axis geometry, named at its own subpaths rather than through the
// `@jbrowse/display-ui` barrel: the barrel reaches react-dom, and reaching it
// from here put the score math and the three config mixins behind a worker
// stub. The components that draw the axis are `./chrome`.
export { axisDrawn } from '@jbrowse/display-ui/axisPlacement'
export {
  DEFAULT_RULE_COLOR,
  SCORE_CAPTION_HEIGHT,
  YSCALEBAR_LABEL_OFFSET,
} from '@jbrowse/display-ui/yAxisConstants'
export {
  AXIS_GUTTER_WIDTH_PX,
  axisPlotBox,
  clampStrokeInsideAxis,
  scoreToAxisY,
} from '@jbrowse/display-ui/yScaleTicks'
export type {
  ValueScale,
  ValueScaleRule,
  YAxis,
  YScaleTicks,
} from '@jbrowse/display-ui'

export { computeYTicks } from './computeYTicks.ts'

export { resolveRenderState } from './resolveRenderState.ts'

export { visibleStats } from './visibleStatsDomain.ts'
export type {
  SettledBlocksView,
  VisibleEntry,
  VisibleStats,
  VisibleStatsSpec,
} from './visibleStatsDomain.ts'

export { scoreRuleMarks, widenRangeToRules } from './scoreRuleMarks.ts'
export type { ScoreRuleMark } from './scoreRuleMarks.ts'
export {
  SMALL_POINT_MAX_DIAMETER_PX,
  appendPointMarker,
} from './pointMarker.ts'

export {
  COVERAGE_AXIS_LABEL,
  SCORE_RANGE_LABEL,
  Y_AXIS_LABEL,
  makeScoreAxisMenuItem,
} from './scoreMenuItems.ts'
export type {
  ScoreAxisMenuItemOptions,
  ScoreRulesModel,
  ScoreScaleModel,
} from './scoreMenuItems.ts'
export { ScoreAxisMixin } from './ScoreAxisMixin.ts'
export { ScoreScaleMixin } from './ScoreScaleMixin.ts'
export { confNodeAt, readYMember, yRuleNodes } from './yScaleRead.ts'
export type { YMember, YScalePaths } from './yScalePaths.ts'
export { WiggleScoreConfigMixin } from './WiggleScoreConfigMixin.ts'
export type { WiggleScoreConfigHost } from './WiggleScoreConfigMixin.ts'
export { YFieldConfigMixin } from './YFieldConfigMixin.ts'
export type { YFieldConfigHost } from './YFieldConfigMixin.ts'
export {
  DEFAULT_SCORE_FIELD,
  EXTENTS,
  SUMMARY_FIELDS,
  isSummaryField,
  summaryFieldOf,
} from './summaryFields.ts'
export type { Extent, SummaryField } from './summaryFields.ts'

export {
  MAX_WIGGLE_CUTS,
  MIN_FILL_WIDTH_PX,
  NO_PREV_START,
  RAMP_LUT_ROW_FADE,
  RENDERING_TYPE_DENSITY,
  RENDERING_TYPE_LINE,
  RENDERING_TYPE_LINE_CENTER,
  RENDERING_TYPE_SCATTER,
  RENDERING_TYPE_XYPLOT,
} from './renderingBackendTypes.ts'
export type {
  SourceRenderData,
  WiggleGPURenderState,
  WiggleRenderingBackend,
  WiggleRenderingType,
} from './renderingBackendTypes.ts'

export type {
  SourceInfo,
  WiggleDataResult,
  WiggleFeatureArrays,
  WiggleSourceData,
} from './dataTypes.ts'

export { type WiggleGpuDisplayModel } from './displayModel.ts'

export { collectWiggleTransferables } from './transferables.ts'
export {
  yScaleSchema,
  yScaleSchemaOptions,
  yScaleSlots,
} from './yScaleConfigSchema.ts'
