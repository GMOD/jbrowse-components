import {
  retiredTextSearchMembers,
  retiredTrackTextSearchKeys,
} from '@jbrowse/add-track-core'
import { types } from '@jbrowse/mobx-state-tree'

import {
  ConfigurationSchema,
  FormatAboutConfigSchemaFactory,
  FormatDetailsConfigSchemaFactory,
  applyRetiredSpellings,
  asWhole,
} from '../../configuration/index.ts'
import { feedsDisplay } from '../../util/displayChoice.ts'
import { expandLooseSearchIndex } from '../../util/expandLooseSearchIndex.ts'
import { isObject, isPlainObject } from '../../util/objectUtils.ts'
import { expandTrackConfigShorthand } from './expandTrackConfigShorthand.ts'
import {
  liftLegacyRendererConfig,
  migrateRetiredDisplays,
} from './migrateTrackConfig.ts'

import type PluginManager from '../../PluginManager.ts'
import type {
  ConfigurationSchemaOptions,
  ConfigurationSchemaType,
  RetiredSpelling,
} from '../../configuration/configurationSchema.ts'
import type {
  IdentifierSlotDef,
  TypeSlotDef,
} from '../../configuration/types.ts'
import type { LegacyDisplaySnapshot } from './migrateTrackConfig.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'

interface TrackConfigSnapshot {
  trackId: string
  name: string
  type: string
  assemblyNames?: unknown
  textSearch?: { adapter?: unknown }
  adapter?: { type?: unknown }
  displays?: LegacyDisplaySnapshot[]
}

/** The capabilities a track's adapter type declares, none for an unknown one. */
export function adapterCapabilities(
  pluginManager: PluginManager,
  adapter: unknown,
) {
  const type = isObject(adapter) ? adapter.type : undefined
  return typeof type === 'string' && pluginManager.hasAdapterType(type)
    ? pluginManager.getAdapterType(type).adapterCapabilities
    : []
}

/**
 * Whether a track's adapter serves what a display type draws from: every
 * `adapterCapabilities` entry the display asks for, among those the adapter
 * type declares.
 */
export function adapterFeeds(pluginManager: PluginManager, adapter: unknown) {
  return feedsDisplay(adapterCapabilities(pluginManager, adapter))
}

/**
 * The display types of `trackType` a track on `adapter` can draw as, in the
 * track type's order.
 */
export function displayTypesFedBy(
  pluginManager: PluginManager,
  trackType: string,
  adapter: unknown,
) {
  return pluginManager
    .getTrackType(trackType)
    .displayTypes.filter(adapterFeeds(pluginManager, adapter))
    .map(d => d.name)
}

// v1–v4 spelt `textSearch` as `textSearching`, with members of other names.
// Each lifts whole, so a member the entry also spells currently wins outright.
const retiredTextSearchSpellings: Record<string, RetiredSpelling> =
  Object.fromEntries(
    Object.entries(retiredTextSearchMembers).map(([old, current]) => [
      old,
      (value: unknown) => ({ [current]: asWhole(value) }),
    ]),
  )

// The newest spelling is declared first, since it wins where two lift onto
// one member: v4's `textSearching`, then v1.3's keys on the track itself.
const retiredTrackSpellings: Record<string, RetiredSpelling> = {
  rpcDriverName: () => ({}),
  textSearching: textSearching => ({
    textSearch: isPlainObject(textSearching)
      ? applyRetiredSpellings(retiredTextSearchSpellings, textSearching)
      : textSearching,
  }),
  ...Object.fromEntries(
    Object.entries(retiredTrackTextSearchKeys).map(([old, current]) => [
      old,
      (value: unknown) => ({ textSearch: { [current]: asWhole(value) } }),
    ]),
  ),
}

/**
 * A raw track entry's `textSearch`, in the current spelling whichever release
 * wrote it, for a reader that has not hydrated the entry.
 */
export function rawTextSearch(track: Record<string, unknown>) {
  const { textSearch } = applyRetiredSpellings(retiredTrackSpellings, track)
  return isPlainObject(textSearch)
    ? applyRetiredSpellings(retiredTextSearchSpellings, textSearch)
    : undefined
}

/**
 * Snapshot normalization shared by every track config schema (including
 * ReferenceSequenceTrack). Loads retired display types as the displays they
 * retired into, runs the `Core-preProcessTrackConfig` extension point,
 * auto-fills a stub display for each of the track type's registered displays
 * whose adapter capabilities the track's adapter declares, folds the
 * `displayDefaults` shorthand into those entries, dedupes by type (first wins),
 * and lifts legacy renderer configs.
 */
export function preprocessTrackConfigSnapshot(
  pluginManager: PluginManager,
  snapshot: Record<string, unknown>,
) {
  const pre = pluginManager.evaluateExtensionPoint(
    /** #extensionPoint Core-preProcessTrackConfig | sync | Rewrite a track config snapshot before it is instantiated */
    'Core-preProcessTrackConfig',
    migrateRetiredDisplays(pluginManager, structuredClone(snapshot)),
  ) as Partial<TrackConfigSnapshot>
  // a non-array `displays` would crash MST union-type probing
  const declared = Array.isArray(pre.displays) ? pre.displays : []
  let displays = declared
  if (pre.trackId !== 'placeholderId') {
    // The displays the config declared lead, in its order; every other one
    // the adapter feeds follows in the track type's own order.
    try {
      const declaredTypes = new Set(declared.map(d => d.type))
      const feeds = adapterFeeds(pluginManager, pre.adapter)
      displays = [
        ...declared,
        ...pluginManager
          .getTrackType(pre.type ?? '')
          .displayTypes.filter(d => !declaredTypes.has(d.name) && feeds(d))
          .map(d => ({ displayId: `${pre.trackId}-${d.name}`, type: d.name })),
      ]
    } catch (e) {
      throw new Error(
        `Unknown track type "${pre.type}" in ${JSON.stringify(pre)}`,
        { cause: e },
      )
    }
  }
  const snap = expandTrackConfigShorthand(
    { ...pre, displays },
    pluginManager,
  ) as TrackConfigSnapshot & { displays: LegacyDisplaySnapshot[] }
  const knownDisplayTypes = new Set(
    pluginManager.getDisplayElements().map(d => d.name),
  )
  // one display per type; the first keeps its place as the default
  const seenTypes = new Set<string>()
  const { textSearch } = snap
  return {
    ...snap,
    ...(textSearch?.adapter
      ? {
          textSearch: {
            ...textSearch,
            adapter: expandLooseSearchIndex(
              textSearch.adapter,
              snap.assemblyNames,
            ),
          },
        }
      : {}),
    displays: snap.displays
      .filter(d => {
        const known = knownDisplayTypes.has(d.type)
        if (!known) {
          console.warn(
            `Dropping display of unknown type "${d.type}" from track "${snap.trackId}": no registered display type has that name`,
          )
        }
        return known
      })
      .filter(d => {
        const dup = seenTypes.has(d.type)
        seenTypes.add(d.type)
        return !dup
      })
      .map(d => liftLegacyRendererConfig(d, snap.trackId)),
  }
}

/**
 * #config BaseTrack
 * Configuration shared by all track types. Concrete tracks (FeatureTrack,
 * AlignmentsTrack, VariantTrack, ...) extend this, so every track accepts these
 * fields in addition to the ones its type adds.
 */
export function createBaseTrackConfig(pluginManager: PluginManager) {
  const none = types.optional(types.undefined, undefined)
  const adapter = pluginManager.pluggableConfigSchemaType('text search adapter')
  // A dispatcher rather than `types.maybe` or member order. Every adapter here
  // is all-default, so an omitted key has to resolve to nothing rather than the
  // first registered adapter (textSearchAdapterSlotOmission.test.ts). And
  // clearing a set slot, as undo does, must not hand `undefined` to the current
  // adapter's preProcessSnapshot, which MST's own matching does to test it.
  const optionalTextSearchAdapter = types.union(
    { dispatcher: snapshot => (snapshot === undefined ? none : adapter) },
    none,
    adapter,
  )
  return ConfigurationSchema(
    'BaseTrack',
    {
      /**
       * #slot
       */
      name: {
        description:
          'descriptive name of the track, falls back to the trackId when unset',
        type: 'string',
        defaultValue: '',
      },
      /**
       * #slot
       * Ids this track went by before, e.g. `["genes"]` after renaming the
       * track `genes` to `genes_v2`. A saved session, share link, URL
       * `tracks=` entry or text-search index naming an old id opens this
       * track. An alias must not be another track's trackId, nor be claimed by
       * two tracks.
       */
      aliases: {
        description: 'ids this track went by before, which still resolve to it',
        type: 'stringArray',
        defaultValue: [],
        advanced: true,
      },
      /**
       * #slot
       */
      assemblyNames: {
        description: 'name of the assembly (or assemblies) track belongs to',
        type: 'stringArray',
        defaultValue: ['assemblyName'],
      },
      /**
       * #slot
       */
      description: {
        description: 'a description of the track',
        type: 'string',
        defaultValue: '',
      },
      /**
       * #slot
       */
      category: {
        description: 'the category and sub-categories of a track',
        type: 'stringArray',
        defaultValue: [],
      },
      /**
       * #slot
       */
      metadata: {
        type: 'frozen',
        description: 'anything to add about this track',
        defaultValue: {},
      },
      /**
       * #slot
       * The source of this track's data. Its `type` names the adapter for
       * the file format (`BamAdapter`, `Gff3TabixAdapter`, ...) and the rest of
       * the object is that adapter's own slots — see the adapter pages for
       * each. Most adapters also accept a `uri` shorthand in place of writing
       * their location slots out.
       */
      adapter: pluginManager.pluggableConfigSchemaType('adapter'),

      textSearch: ConfigurationSchema(
        'textSearch',
        {
          /**
           * #slot textSearch.attributes
           */
          attributes: {
            type: 'stringArray',
            description:
              'list of which feature attributes to index for text searching',
            defaultValue: ['Name', 'ID', 'symbol', 'gene', 'locus_tag'],
            advanced: true,
          },
          /**
           * #slot textSearch.excludeTypes
           */
          excludeTypes: {
            type: 'stringArray',
            description:
              'list of feature types to exclude in text search index',
            defaultValue: ['CDS', 'exon'],
            advanced: true,
          },
          /**
           * #slot textSearch.includeTypes
           * The only feature types to index, dropping every other type in the
           * file. Empty (the default) means no allow list, i.e. index
           * everything `excludeTypes` does not name.
           *
           * Use this instead of the exclude list when the file draws from a
           * vocabulary you do not control. An NCBI RefSeq GFF3 uses 115 feature
           * types, 80 of them leaf records with nothing to search for — a `match`
           * is labelled with a bare UUID, a `cDNA_match` with an MD5, every
           * `biological_region` with the literal string "biological region" — so
           * a deny list leaks whichever type is added next, while the allow list
           * (gene, pseudogene, and the transcript types) does not grow. Both may
           * be set: this one admits, the exclude list then narrows.
           *
           * GFF3 only; the GTF and VCF indexers do not filter by type.
           */
          includeTypes: {
            type: 'stringArray',
            description:
              'the only feature types to index; empty means index every type not excluded',
            defaultValue: [],
            advanced: true,
          },

          /**
           * #slot textSearch.adapter
           * a per-track name search index, normally a `TrixTextSearchAdapter`
           * over what `jbrowse text-index --tracks` built; `'genes.ix'` is
           * enough, searching this track's assemblies. Without one, this
           * track's features are only findable through an assembly-wide search
           * adapter.
           */
          adapter: optionalTextSearchAdapter,
        },
        { retired: retiredTextSearchSpellings },
      ),

      /**
       * #slot
       * An **array** of full display configs, e.g.
       * `displays: [{ type: 'LinearBasicDisplay', encoding: { color: { value: 'green' } } }]`.
       * Each entry names a display `type`; use this when you need exact
       * control — your own `displayId`, different settings for two displays,
       * or choosing which display is the default.
       *
       * For the common case, prefer the `displayDefaults` shorthand instead — an
       * object of appearance settings (e.g.
       * `displayDefaults: { encoding: { color: { value: 'green' } } }`)
       * that JBrowse routes to every display of the track whose slot by that
       * name takes the value, so you don't have to name the display or write
       * the array. A `type` in it names the
       * one display it reaches.
       *
       * See the [track config guide](/docs/config_guides/tracks/#configuring-displays).
       */
      displays: types.array(pluginManager.pluggableConfigSchemaType('display')),

      /**
       * #slot
       * jexl callbacks that add, rewrite or hide fields in this track's
       * feature-details panel. The same schema exists session-wide as
       * `configuration.formatDetails`.
       */
      formatDetails: FormatDetailsConfigSchemaFactory(),

      /**
       * #slot
       * jexl callbacks that add, rewrite or hide fields in this track's About
       * dialog. The same schema exists session-wide as
       * `configuration.formatAbout`.
       */
      formatAbout: FormatAboutConfigSchemaFactory(),
    },
    {
      preProcessSnapshot: s2 =>
        preprocessTrackConfigSnapshot(pluginManager, s2),
      /**
       * #identifier
       */
      explicitIdentifier: 'trackId',
      explicitlyTyped: true,
      closed: true,
      retired: retiredTrackSpellings,
    },
  )
}

export type BaseTrackConfigSchema = ReturnType<typeof createBaseTrackConfig>
export type BaseTrackConfig = Instance<BaseTrackConfigSchema>

/**
 * The slots every track schema declares the same way, the base track's and the
 * reference sequence track's alike. An interface, so a declaration naming a
 * track config prints this name rather than the base track's whole definition.
 */
export interface TrackConfigDefinition extends Pick<
  BaseTrackDefinition,
  | 'trackId'
  | 'type'
  | 'name'
  | 'description'
  | 'adapter'
  | 'displays'
  | 'metadata'
  | 'formatAbout'
> {}

type BaseTrackDefinition =
  BaseTrackConfigSchema extends ConfigurationSchemaType<infer DEFINITION, any>
    ? DEFINITION
    : never

/** What every track type's schema is, whatever slots it adds. */
export type TrackConfigSchema = ConfigurationSchemaType<
  TrackConfigDefinition,
  ConfigurationSchemaOptions<undefined, undefined>
>

/** A live track config of any track type. */
export type TrackConfigModel = Instance<TrackConfigSchema>

/**
 * A live track config whose other members a raw read reaches as `unknown`, as
 * it does on a frozen `TrackConfigEntry`. Not `PluggableConfigNode &`: a second
 * node brand in the intersection widens every slot read back to `any`.
 */
export type TrackConfigNode = TrackConfigModel & {
  readonly [key: string]: unknown
}

/** What every display config declares, whatever display type it is. */
export interface DisplayConfigDefinition {
  displayId: IdentifierSlotDef
  type: TypeSlotDef
}

/** A track's `displays` entry, the union of every display's config schema. */
export type DisplayConfigSchema = ConfigurationSchemaType<
  DisplayConfigDefinition,
  ConfigurationSchemaOptions<undefined, undefined>
>

/**
 * A live display config of any display type, its other members a raw
 * `unknown`, as `TrackConfigNode` is for a track.
 */
export type DisplayConfigNode = Instance<DisplayConfigSchema> & {
  readonly [key: string]: unknown
}
