import {
  getType,
  isStateTreeNode,
  isType,
  unwrapType,
} from '@jbrowse/mobx-state-tree'

import type {
  ConfigurationSchemaDefinition,
  MergedConfigurationSchemaOptions,
  RetiredSpelling,
} from './configurationSchema.ts'
import type { ConfigSlotDefinition } from './configurationSlot.ts'
import type {
  AnyConfigurationModel,
  AnyConfigurationSchemaType,
} from './types.ts'
import type { IAnyType } from '@jbrowse/mobx-state-tree'

export interface ConfigurationSchemaMetadata {
  /** the name `ConfigurationSchema` was given, e.g. `FeatureColor` */
  name: string
  /** the raw slot/sub-schema/constant table, also carrying per-slot editor metadata */
  definition: ConfigurationSchemaDefinition
  /**
   * construction options (identifier kind, baseConfiguration, etc.) as stored,
   * i.e. with any `baseConfiguration`'s hooks already composed in
   */
  options: MergedConfigurationSchemaOptions<any, any>
  /** the `featureField` slots, which the reader hands over as written */
  featureFields: ReadonlySet<string>
  /** the slots that refuse a `jexl:` string: every one but a callback and a featureField */
  takesNoCallback: ReadonlyMap<string, string>
  /** the slots declaring an `exclusiveMinimum`, by name */
  bounded: ReadonlyMap<string, ConfigSlotDefinition>
  /** the keys a snapshot may write: each member, then `type` and the identifier */
  declared: ReadonlySet<string>
  /** `options.retired` less the names the schema declares, which are its slots */
  retired: Readonly<Record<string, RetiredSpelling>>
}

// Per-schema metadata keyed by the model type `ConfigurationSchema` builds. A
// lookup arrives by any handle on it — the stripDefault wrapper the factory
// returns and a sub-schema property holds, an `optional` or `snapshotProcessor`
// around that, a resolved `types.late`, or `getType(node)` — and `unwrapType`
// takes each to the model. The type stays a plain MST type, "is this a config
// schema" is registry membership, and the map is weak, so a discarded schema
// type is collected normally.
const schemaRegistry = new WeakMap<IAnyType, ConfigurationSchemaMetadata>()

export function registerConfigurationSchema(
  type: IAnyType,
  metadata: ConfigurationSchemaMetadata,
) {
  schemaRegistry.set(type, metadata)
}

/**
 * A schema's metadata, by the schema type or a live node of it. Undefined for
 * anything `ConfigurationSchema` did not build — a pluggable union, an array
 * of schemas, a slot definition — so a caller asks it of any definition entry.
 */
export function getConfigurationSchemaMetadata(thing: unknown) {
  const type = isType(thing)
    ? thing
    : isStateTreeNode(thing)
      ? getType(thing)
      : undefined
  return type && schemaRegistry.get(unwrapType(type))
}

/** the schema's page in the config reference, which lists every setting */
export function configReferenceUrl(conf: AnyConfigurationModel) {
  const name = getConfigurationSchemaMetadata(conf)?.name
  return name
    ? `https://jbrowse.org/jb2/docs/config/${name.toLowerCase()}/`
    : 'https://jbrowse.org/jb2/docs/config_guide/'
}

export interface ConfigurationSchemaUnionMetadata {
  /** the name `ConfigurationSchemaUnion` was given, e.g. `MarkTransform` */
  name: string
  /** each member schema, keyed by the `type` it answers to */
  members: Record<string, AnyConfigurationSchemaType>
}

const unionRegistry = new WeakMap<IAnyType, ConfigurationSchemaUnionMetadata>()

export function registerConfigurationSchemaUnion(
  type: IAnyType,
  metadata: ConfigurationSchemaUnionMetadata,
) {
  unionRegistry.set(type, metadata)
}

/**
 * The name and members of a union `ConfigurationSchemaUnion` built, or
 * undefined for any other type — a pluggable element union included.
 */
export function getConfigurationSchemaUnion(type: IAnyType) {
  return unionRegistry.get(type)
}

/**
 * The slot/sub-schema/constant table for a config (includes slots merged in from
 * `baseConfiguration` at schema construction). Undefined when the argument isn't
 * a registered configuration schema. The single accessor for "what are this
 * config's slots?" — shared by the slot facade and `fullConfSnapshot`.
 *
 * Takes a live node *or* the schema type itself: a caller enumerating
 * registered element types (`ConfigSlotDefaults.test.ts`) holds only the type,
 * and for a track schema it cannot get a node — `explicitIdentifier` makes
 * `trackId` a required MST identifier, so there is nothing to `create({})`.
 */
export function getConfigurationSchemaDefinition(
  nodeOrType: AnyConfigurationModel | IAnyType,
) {
  return getConfigurationSchemaMetadata(nodeOrType)?.definition
}

/**
 * The entry a schema's definition declares under `key`, undefined for a key it
 * does not declare. An own-property read: a bare `definition[key]` would find
 * `toString` or `constructor` on a user-supplied key.
 */
export function declaredMember<T>(table: Record<string, T>, key: string) {
  return Object.hasOwn(table, key) ? table[key] : undefined
}
