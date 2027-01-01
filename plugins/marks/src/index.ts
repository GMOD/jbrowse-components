import Plugin from '@jbrowse/core/Plugin'

import LinearMarkDisplayF from './LinearMarkDisplay/index.ts'
import LinearMultiRowFeatureDisplayF from './LinearMultiRowFeatureDisplay/index.ts'
import MarkGetDrawnFeatureIds from './MarkGetDrawnFeatureIds.ts'
import MarkGetFieldCandidates from './MarkGetFieldCandidates.ts'
import MarkRowsRPCF from './MarkRowsRPC/index.ts'
import MarkScanPlotFields from './MarkScanPlotFields.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export { ReactComponent as LinearMarkDisplayReactComponent } from './LinearMarkDisplay/index.ts'
export {
  configSchemaFactory as linearMarkDisplayConfigSchemaFactory,
  markListSchema,
} from './LinearMarkDisplay/configSchema.ts'
export {
  layerColorScale,
  markColorOf,
  markColorsOf,
  withMarkColor,
} from './LinearMarkDisplay/markColor.ts'
export {
  buildMarkLegend,
  constantKeyScales,
  keySettingOf,
  markColorScales,
  paintScalesOver,
} from './LinearMarkDisplay/legend.ts'
export { findMarkHit } from './LinearMarkDisplay/findMarkHit.ts'
export {
  layerRequestsOf,
  markChannelsOf,
  markEntryOf,
  markLayerRequest,
} from './LinearMarkDisplay/markRequest.ts'
export {
  MIN_MARK_WIDTH_PX,
  buildLensedMarkList,
  buildMarkList,
  highestRow,
  markDrawsAt,
} from './LinearMarkDisplay/markList.ts'
export {
  baselineReached,
  valueInsetPxOf,
  visibleLayersDomain,
} from './LinearMarkDisplay/markAutoscale.ts'
export { markSizeOf } from './LinearMarkDisplay/markConfigViews.ts'
export { markPlotProblems } from './LinearMarkDisplay/markPlotProblems.ts'
export { stepChannels } from './LinearMarkDisplay/stepChannels.ts'
export type {
  LinearMarkDisplayConfigModel,
  MarkConfig,
  MarkTransformStepConfig,
} from './LinearMarkDisplay/configSchema.ts'
export type {
  MarkSnapshot,
  StepSnapshot,
} from './LinearMarkDisplay/markProblems.ts'
export type { MarkHitInfo } from './LinearMarkDisplay/findMarkHit.ts'
export type { MarkLegendSection } from './LinearMarkDisplay/legend.ts'
export type { FacetLayout } from './LinearMarkDisplay/facet.ts'
export type {
  RegionLayer,
  VisibleLayer,
} from './LinearMarkDisplay/markAutoscale.ts'
export type {
  LensedMark,
  MarkEntry,
  MarkLens,
  MarkRegionData,
  MarkRenderState,
  StoredLayer,
} from './LinearMarkDisplay/markList.ts'
export type { DefaultPlot } from './LinearMarkDisplay/plotDefault.ts'
export type { SharedKey } from './LinearMarkDisplay/pinDistinct.ts'
export type {
  CompiledRowGroup,
  RowGroup,
} from './LinearMarkDisplay/rowGroups.ts'
export type {
  RowCompare,
  RowCompareBy,
} from './LinearMarkDisplay/rowCompare.ts'
export type {
  ColorSource,
  HeldColor,
  HiddenCategory,
  ValueColor,
} from './LinearMarkDisplay/markColor.ts'

export type { LinearMarkDisplayStateModel } from './LinearMarkDisplay/model.ts'
export type { LinearMultiRowFeatureDisplayStateModel } from './LinearMultiRowFeatureDisplay/model.ts'

export default class MarksPlugin extends Plugin {
  name = 'MarksPlugin'

  install(pluginManager: PluginManager) {
    LinearMarkDisplayF(pluginManager)
    LinearMultiRowFeatureDisplayF(pluginManager)
    MarkRowsRPCF(pluginManager)
    pluginManager.addRpcMethod(() => new MarkScanPlotFields(pluginManager))
    pluginManager.addRpcMethod(() => new MarkGetFieldCandidates(pluginManager))
    pluginManager.addRpcMethod(() => new MarkGetDrawnFeatureIds(pluginManager))
  }
}
