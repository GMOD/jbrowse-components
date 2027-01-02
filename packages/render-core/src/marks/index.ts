export { defineMark, withPassId } from './types.ts'
export { paintMarkBlocks } from './markPaint.ts'
export type { BlockBand } from './markPaint.ts'
export { planMarks } from './markPlan.ts'
export { inkOfInstances, shiftInk } from './markInk.ts'
export { backToFront, nearestMarkHit, valueWindow } from './nearestMarkHit.ts'
export { barMark } from './barMark.ts'
export { pointInstance, pointMark } from './pointMark.ts'
export { ruleMark } from './ruleMark.ts'
export { spanMark } from './spanMark.ts'
export {
  BandPen,
  interleavedSpans,
  lineCenterMark,
  lineMarkOf,
  lineStepMark,
  rowLineFrame,
  traceCenter,
  traceStep,
} from './lineMark.ts'
export {
  linkApexes,
  linkFeet,
  linkInstance,
  linkMark,
  linksOnCanvas,
  linksReachingX,
  LINK_ELSEWHERE,
  LINK_NO_REGION,
} from './linkMark.ts'
export {
  drawsFromFar,
  linkedRegion,
  reachesRegion,
  regionPx,
} from './linkRegion.ts'
export { connectorEnds, connectorMark } from './connectorMark.ts'
export { connectorPlacement } from './connectorPlacement.ts'
export {
  CONNECTOR_ARROW,
  CONNECTOR_BOW,
  CONNECTOR_LEADING_2,
  CONNECTOR_MAX_REACH_PX,
  CONNECTOR_MINUS_1,
  CONNECTOR_MINUS_2,
  CONNECTOR_RUN_FIRST,
  CONNECTOR_RUN_LAST,
  CONNECTOR_STRAIGHT,
} from '../shaders/connectorMark.consts.generated.ts'
export { ellipseNearest } from './ellipseDistance.ts'
export { appendGlyph, pointInsetPx } from './glyphPaint.ts'
export { recordPath } from './pathRecorder.ts'
export { abgrToCssRgba, makeAbgrFill } from './colorFill.ts'
export {
  RAMP_NOT_A_NUMBER_COLOR,
  RAMP_NO_VALUE_BITS,
  RAMP_NO_VALUE_COLOR,
} from '../shaders/markColor.generated.ts'
export {
  RAMP_LINE_BANDS,
  instanceColor,
  isThreshold,
  paintColors,
  rampAsThreshold,
  rampUniforms,
  rampValueBits,
  thresholdBandOf,
} from './markRamp.ts'
export { HIDDEN_ROW, NO_ROW_COLOR, RowKeys, buildRowTable } from './rowTable.ts'
export {
  keySlot,
  rowColor,
  rowSlot,
  rowTableKeys,
  rowTableTextures,
} from './rowLane.ts'
export {
  predecessorReach,
  rowSpanIndex,
  segmentsIntoRow,
  spansInRow,
} from './rowSpanIndex.ts'

export type { MarkPlan } from './markPlan.ts'
export type { MarkInstance } from './markInk.ts'
export type { HitWindow, NearestMarkHit } from './nearestMarkHit.ts'
export type {
  Mark,
  MarkBand,
  MarkContext2D,
  MarkFrame,
  MarkImage,
  MarkColorScale,
  MarkRamp,
  MarkTexels,
  MarkThreshold,
  MarkTexture,
  MarkValueScaleType,
  InkRect,
  MarkHit,
  MarkShape,
  PlannedPass,
  StagedUniforms,
  TextureBinder,
} from './types.ts'
export type { BarChannels, BarParams } from './barMark.ts'
export type { PointChannels, PointParams } from './pointMark.ts'
export type { RuleChannels, RuleParams } from './ruleMark.ts'
export type { SpanChannels, SpanParams } from './spanMark.ts'
export type {
  LineChannels,
  LineFrame,
  LineInterpolate,
  LineParams,
  LineSpans,
} from './lineMark.ts'
export type {
  LinkApex,
  LinkChannels,
  LinkParams,
  LinkReachParams,
  LinkRegion,
  LinkSizeScale,
} from './linkMark.ts'
export type { ConnectorChannels, ConnectorParams } from './connectorMark.ts'
export type { ConnectorPlacement } from './connectorPlacement.ts'
export type { RowTable } from './rowTable.ts'
export type { RowSpanIndex } from './rowSpanIndex.ts'
export type { ColorChannel } from './markRamp.ts'
