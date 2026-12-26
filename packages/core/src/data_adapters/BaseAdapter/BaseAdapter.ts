import {
  ConfigurationSchema,
  readConfObject,
} from '../../configuration/index.ts'
import { getAdapterId } from './getAdapterId.ts'

import type PluginManager from '../../PluginManager.ts'
import type {
  AnyConfigurationModel,
  ConfigurationLeafSlotName,
  ConfigurationLeafSlotPath,
  ConfigurationSchemaForModel,
  ConfigurationSlotPathValue,
  ConfigurationSlotValue,
} from '../../configuration/index.ts'
import type { getSubAdapterType } from '../dataAdapterCache.ts'

const EmptyConfig = ConfigurationSchema('empty', {})

export class BaseAdapter<
  CONF extends AnyConfigurationModel = AnyConfigurationModel,
> {
  config: CONF
  getSubAdapter: getSubAdapterType
  pluginManager?: PluginManager

  /**
   * The reference sequence this instance reads, as the adapter config of the
   * assembly the request that built it named. Part of the instance's identity:
   * dataAdapterCache keys a {@link READS_REFERENCE} adapter on its config AND
   * this, so one BAM shown on two genomes is two instances, each reading its
   * own. Undefined when the building request named no genome, or when this is a
   * member of a wrapper whose type does not declare READS_REFERENCE, and a
   * reference read then throws rather than guessing. Instance state rather than a
   * per-call argument because `CramAdapter` binds its reference fetch into the
   * `IndexedCramFile` at construction, inside @gmod/cram's slice cache.
   */
  readonly sequenceAdapterConfig?: Record<string, unknown>

  static capabilities: string[] = []

  constructor(
    config: CONF = EmptyConfig.create() as CONF,
    getSubAdapter?: getSubAdapterType,
    pluginManager?: PluginManager,
    sequenceAdapterConfig?: Record<string, unknown>,
  ) {
    this.config = config
    this.getSubAdapter =
      getSubAdapter ??
      (() => {
        throw new Error(
          `${this.config.type} was built with no way to open another adapter`,
        )
      })
    this.pluginManager = pluginManager
    this.sequenceAdapterConfig = sequenceAdapterConfig
  }

  private cachedId?: string

  /**
   * @deprecated a hash of the adapter config, which built-in adapters no
   * longer put in their feature ids: a feature id is unique within its
   * adapter, and code telling two tracks' features apart pairs it with the
   * trackId (`session.selectionTrackId`)
   */
  get id() {
    this.cachedId ??= getAdapterId(this.config)
    return this.cachedId
  }

  /**
   * Called once, when the last session holding this adapter lets go and
   * dataAdapterCache drops it. An adapter whose library keeps parsed data
   * clears it here, so the memory and its charge to the shared budget in
   * cacheBudgets go back now rather than when the collector takes the cache.
   */
  freeResources() {}

  /** shorthand for `readConfObject(this.config, arg)` */
  getConf<
    const SLOT extends
      | ConfigurationLeafSlotName<ConfigurationSchemaForModel<CONF>>
      | ConfigurationLeafSlotPath<ConfigurationSchemaForModel<CONF>> =
      ConfigurationLeafSlotName<ConfigurationSchemaForModel<CONF>>,
  >(
    arg: SLOT,
    args?: Record<string, unknown>,
  ): SLOT extends string
    ? ConfigurationSlotValue<ConfigurationSchemaForModel<CONF>, SLOT>
    : ConfigurationSlotPathValue<ConfigurationSchemaForModel<CONF>, SLOT> {
    return readConfObject(this.config, arg, args)
  }
}
