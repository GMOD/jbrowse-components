export { configManifest } from './configManifest.generated.ts'
export { configJsonSchema } from './configSchema.generated.ts'
export { misnamedByTitle } from './misnamed.ts'
export {
  type PluginManifest,
  pluginManifestOf,
  withPluginManifests,
  withPluginSchemas,
} from './pluginManifest.ts'
export {
  type SchemaValidator,
  coreSchemaValidator,
  createSchemaValidator,
} from './schemaValidate.ts'
export { trackTypeOf, validateConfig } from './validateConfig.ts'
export type { ConfigManifest, Problem, ValidationResult } from './types.ts'
