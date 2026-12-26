import {
  declaredMember,
  getConfigurationSchemaDefinition,
  getConfigurationSchemaMetadata,
} from '../configuration/schemaRegistry.ts'
import PluggableElementBase from './PluggableElementBase.ts'

import type { AnyConfigurationSchemaType } from '../configuration/index.ts'
import type { AdapterClassFor } from '../data_adapters/BaseAdapter/index.ts'

export interface AdapterMetadata {
  category?: string
  hiddenFromGUI?: boolean
  description?: string
  /**
   * File names this adapter is a valid reading of, but which the extension
   * guess does not hand it — either because another adapter claims the same
   * extension (an all-vs-all PAF looks like any `.paf`) or because no guesser
   * claims it at all.
   *
   * Purely an "Add track" hint: it does not enter
   * `Core-guessAdapterForLocation`, which stays a single first-match-wins chain,
   * so it changes nothing about what a file resolves to headlessly, from the
   * CLI, or in an existing plugin's guesser. What it does is let the form say
   * the alternative exists at the moment the adapter is chosen, instead of
   * leaving it to be found in a dropdown of every adapter JBrowse has.
   *
   * State the fact, not a preference — every adapter naming a pattern is
   * offered together, in registration order, with the guess still selected.
   */
  alsoReads?: RegExp
  /**
   * Suffixes of index files this adapter reads beside its data file, for a
   * format the format table in `@jbrowse/add-track-core` does not list — a
   * graph's `.walks.gz` and its `.walks.gz.idx`. A selection of files pairs a
   * data file with an index under one of these as it does a `.bam` with its
   * `.bai`.
   */
  indexSuffixes?: string[]
}

/** Expand a raw adapter config snapshot (plain JSON) to its canonical form. */
export type NormalizeSnapshot = (
  snap: Record<string, unknown>,
) => Record<string, unknown>

export default class AdapterType<
  SCHEMA extends AnyConfigurationSchemaType = any,
> extends PluggableElementBase {
  getAdapterClass: () => Promise<AdapterClassFor<SCHEMA>>

  configSchema: SCHEMA

  adapterCapabilities: string[]

  adapterMetadata?: AdapterMetadata

  /**
   * The config schema's own `preProcessSnapshot`, which expands a shorthand
   * (e.g. just `{type, uri}`) to the canonical form, for code reading location
   * keys off plain JSON before MST builds the config.
   */
  get normalizeSnapshot(): NormalizeSnapshot | undefined {
    return getConfigurationSchemaMetadata(this.configSchema)?.options
      .preProcessSnapshot
  }

  /** Whether the adapter's config schema declares the slot `key`. */
  declaresSlot(key: string) {
    const definition = getConfigurationSchemaDefinition(this.configSchema)
    return !!definition && declaredMember(definition, key) !== undefined
  }

  /**
   * The config key holding the adapter's primary file location (e.g.
   * `'vcfGzLocation'`). Used by import forms to extract the file location from
   * a track's adapter config.
   */
  locationKey?: string

  constructor(
    stuff: {
      name: string
      configSchema: SCHEMA
      displayName?: string
      aliases?: string[]
      adapterCapabilities?: string[]
      adapterMetadata?: AdapterMetadata
      locationKey?: string
    } & (
      | { getAdapterClass: () => Promise<AdapterClassFor<SCHEMA>> }
      | {
          /**
           * @deprecated pass `getAdapterClass`, which loads the class on first
           * use. Still read for the prebuilt plugin bundles that register with
           * it.
           */
          AdapterClass: AdapterClassFor<SCHEMA>
        }
    ),
  ) {
    super(stuff)
    this.getAdapterClass =
      'getAdapterClass' in stuff
        ? stuff.getAdapterClass
        : async () => stuff.AdapterClass
    this.configSchema = stuff.configSchema
    this.adapterCapabilities = stuff.adapterCapabilities ?? []
    this.adapterMetadata = stuff.adapterMetadata
    this.locationKey = stuff.locationKey
  }
}
