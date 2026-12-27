export {
  ConfigurationReference,
  ConfigurationSchema,
  hydrateTrackConfig,
} from './configurationSchema.ts'
export type {
  ConfigurationSchemaDefinition,
  RetiredSpelling,
} from './configurationSchema.ts'
export { analyticsConfigSchema } from './analyticsConfigSchema.ts'
export { ConfigurationSchemaUnion } from './configurationSchemaUnion.ts'
export type { ConfigurationSchemaUnionType } from './configurationSchemaUnion.ts'
// Named in the shape `ConfigurationSchema()` returns, so every downstream
// `configSchema` declaration emit has to be able to reach them by name.
export type { ConfigSlotDefinition } from './configurationSlot.ts'

export type {
  AnyConfiguration,
  AnyConfigurationModel,
  AnyConfigurationSchemaType,
  AnyConfigurationSnapshot,
  AnyTrackConfig,
  ConfigModelForFields,
  ConfigModelForSlots,
  ConfigSchemaForSlots,
  ConfigNodeActions,
  ConfigNodeBrand,
  ConfigNodeProps,
  ConfigurationLeafSlotName,
  ConfigurationLeafSlotPath,
  ConfigurationSchemaForModel,
  ConfigurationSlotName,
  ConfigurationSlotPath,
  ConfigurationSlotPathValue,
  ConfigurationSlotValue,
  ConfigurationSnapshot,
  HostChecksSlotNames,
  IdentifierSlotDef,
  PluggableConfigNode,
  PluggableConfigSnapshot,
  SlotValueByType,
  TrackConfigEntry,
  TypeSlotDef,
} from './types.ts'

export {
  configReferenceUrl,
  declaredMember,
  getConfigurationSchemaDefinition,
  // exported for scripts/generateConfigManifest.ts, which needs the
  // preProcessSnapshot off a schema whose pluggable type does not expose one —
  // TextSearchAdapterType, where the shorthand is nonetheless the documented
  // way to write the config
  getConfigurationSchemaMetadata,
  getConfigurationSchemaUnion,
} from './schemaRegistry.ts'
export type { ConfigurationSchemaUnionMetadata } from './schemaRegistry.ts'
export {
  getTypeNamesFromExplicitlyTypedUnion,
  isBareConfigurationSchemaType,
  isConfigurationModel,
  isConfigurationSchemaType,
  isConstantEntry,
  isSlotDefinitionEntry,
} from './schemaTypes.ts'
export { partitionAdvanced } from './partitionAdvanced.ts'
export { FormatAboutConfigSchemaFactory } from './formatAboutConfigSchema.ts'
export { FormatDetailsConfigSchemaFactory } from './formatDetailsConfigSchema.ts'
export { HierarchicalConfigSchemaFactory } from './hierarchicalConfigSchema.ts'
export { PreferencesConfigSchemaFactory } from './preferencesConfigSchema.ts'
export { mergeFormatCallbacks } from './mergeFormatCallbacks.ts'
export {
  evaluateForFeature,
  readConfObject,
  readConfigValue,
} from './readConfObject.ts'
export {
  applyConfSettings,
  getConf,
  mergeConfSettings,
  setConf,
  keyedWritesAt,
  writesWholeAt,
} from './getConf.ts'
export type { ConfSettingsReport } from './getConf.ts'
export {
  type KeyedWrites,
  changesKeyedField,
  isKeyedWrites,
  keyedBase,
  keyedInForce,
  staleKeyedMembers,
} from '@jbrowse/add-track-core'
export {
  dataFileOf,
  fillLocations,
  siblingOf,
  siblingUri,
} from './fillLocations.ts'
export {
  applyRetiredSpellings,
  canonicalSpelling,
  declaredSnapshot,
  liftRetiredSpellings,
  preProcessConfigSnapshot,
  preProcessSnapshotWith,
  refuseOnWrite,
  refusingUndeclaredKeys,
} from './snapshotPreprocess.ts'
export { shorthandTargets, shorthandTargetsOf } from './schemaTypes.ts'
export type { ShorthandForm } from './schemaTypes.ts'
export { requirementProblems } from './requirements.ts'
export type {
  ConfigurationSchemaRequirement,
  RequirementProblem,
} from './requirements.ts'
export {
  expandTabixShorthand,
  indexSnapshot,
  requestedIndexType,
  tabixIndexSnapshot,
} from './tabixShorthand.ts'
export { expandSidecarShorthand, expandUriShorthand } from './uriShorthand.ts'
export { bamIndexFields, bamIndexSchema } from './bamIndexFields.ts'
export { tabixIndexFields, tabixIndexSchema } from './tabixIndexFields.ts'
export { fillIndexType, indexSuffix, isCsiLocation } from './indexType.ts'
export type { IndexType, SiblingIndexType } from './indexType.ts'
export { evaluateJexl, isCallbackValue } from './slotValueUtils.ts'
export { toCallbackValue, toFixedValue } from './configurationSlot.ts'
export {
  getSlotDefinition,
  isConfigurationSlot,
  makeSlotFacade,
  slotChoices,
  slotValueRefusal,
} from './slotFacade.ts'
export type { SlotFacade } from './slotFacade.ts'
export { fileLocationSlots } from './fileLocationSlots.ts'
export type { FileLocationSlot } from './fileLocationSlots.ts'
export { fullConfSnapshot } from './fullConfSnapshot.ts'
export {
  expressionList,
  filterTakesExpressions,
  isExpressionList,
  keyedValueInForce,
  liftPlot,
  parsePlot,
  plotKeysOf,
  plotList,
  plotOf,
  plotWrites,
} from './plot.ts'
export type { Plot, PlotExample, PlotWriteOptions } from './plot.ts'
