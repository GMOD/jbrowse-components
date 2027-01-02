import { currentTextSearch } from '@jbrowse/add-track-core'
import { getSnapshot, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import {
  hydrateTrackConfig,
  isConfigurationModel,
  readConfObject,
} from '../configuration/index.ts'
import { adapterConfigCacheKey } from '../data_adapters/dataAdapterCache.ts'
import { checkAbortSignal, isAbortException } from '../util/aborting.ts'
import { searchIndexKey } from '../util/expandLooseSearchIndex.ts'
import { isObject } from '../util/objectUtils.ts'
import {
  allSessionTracks,
  canonicalAssemblyNames,
  canonicalTrackId,
  getConfAssemblyNamesOrNone,
} from '../util/tracks.ts'
import { rankResults } from './rankResults.ts'

import type PluginManager from '../PluginManager.ts'
import type {
  AnyConfigurationModel,
  AnyTrackConfig,
} from '../configuration/index.ts'
import type {
  BaseTextSearchAdapter,
  BaseTextSearchArgs,
} from '../data_adapters/BaseAdapter/index.ts'
import type {
  LooseSearchIndex,
  TextSearchAdapterConfig,
} from '../util/expandLooseSearchIndex.ts'
import type BaseResult from './BaseResults.ts'
import type { IAnyType } from '@jbrowse/mobx-state-tree'

// A misconfigured or unreachable index (a 404 .ix, a names index given a local
// path) must not take down search as a whole: the remaining indexes, and
// the refName results the caller merges in afterwards, are still useful. The
// failures are logged and handed back, so a miss can say an index failed rather
// than that the name is absent. An abort is not a failure — every keystroke
// supersedes the previous query, so logging those would turn normal typing
// into console spam.
async function settle<T>(promises: Promise<T>[], message: string) {
  const values: T[] = []
  const failures: unknown[] = []
  for (const settled of await Promise.allSettled(promises)) {
    if (settled.status === 'fulfilled') {
      values.push(settled.value)
    } else if (!isAbortException(settled.reason)) {
      console.error(message, settled.reason)
      failures.push(settled.reason)
    }
  }
  return { values, failures }
}

export interface SearchIndex {
  conf: AnyConfigurationModel
  /** the track a per-track index belongs to */
  trackId?: string
}

export interface TextSearchReport {
  results: BaseResult[]
  /** the indexes covering the assembly, zero when it has none to search */
  indexCount: number
  /** what each index that could not answer threw */
  failures: unknown[]
}

export default class TextSearchManager {
  private adapters = new Map<string, Promise<BaseTextSearchAdapter>>()

  constructor(public pluginManager: PluginManager) {}

  clearCache() {
    this.adapters.clear()
  }

  loadTextSearchAdapters(assemblyName: string) {
    return settle(
      this.relevantIndexes(assemblyName).map(async ({ conf, trackId }) => ({
        adapter: await this.loadAdapter(conf),
        trackId,
      })),
      'failed to load text search adapter',
    )
  }

  private loadAdapter(conf: AnyConfigurationModel) {
    const key = adapterConfigCacheKey(getSnapshot(conf))
    let adapter = this.adapters.get(key)
    if (!adapter) {
      const loading = this.pluginManager
        .getTextSearchAdapterType(conf.type)
        .getAdapterClass()
        .then(
          AdapterClass =>
            new AdapterClass(
              conf,
              undefined,
              this.pluginManager,
            ) as BaseTextSearchAdapter,
        )
      loading.catch(() => {
        // so a later search can retry
        if (this.adapters.get(key) === loading) {
          this.adapters.delete(key)
        }
      })
      this.adapters.set(key, loading)
      adapter = loading
    }
    return adapter
  }

  /** @deprecated read `relevantIndexes`, which also names each index's track */
  relevantAdapters(assemblyName: string) {
    return this.relevantIndexes(assemblyName).map(index => index.conf)
  }

  relevantIndexes(assemblyName: string): SearchIndex[] {
    const { rootModel } = this.pluginManager
    const aggregateTextSearchAdapters =
      rootModel?.jbrowse.aggregateTextSearchAdapters ?? []
    // The caller searches an assembly by the name the session knows it by,
    // while an index names whatever the track it was built from named — so both
    // sides go through the aliases, as every other "does this belong to this
    // assembly" test in the app now does. Absent a session there is nothing to
    // resolve against and the raw name is the best available answer.
    const assemblyManager = rootModel?.session?.assemblyManager
    const canonical = (names: string[]) =>
      assemblyManager
        ? canonicalAssemblyNames(names, assemblyManager)
        : names.filter(name => !!name)
    const [wanted] = canonical([assemblyName])
    const matches = (names: string[] | undefined) =>
      !!wanted && !!names && canonical(names).includes(wanted)
    const session = rootModel?.session
    const saved = Object.values(
      session?.connectionTextSearchAdapters ?? {},
    ).flatMap(indexes =>
      indexes.filter(
        ({ assemblyNames }) =>
          Array.isArray(assemblyNames) && matches(assemblyNames),
      ),
    )
    // the config and each hub may name the same file
    const aggregates = new Map<unknown, AnyConfigurationModel>()
    for (const conf of [
      ...this.getAdaptersWithAssembly(matches, aggregateTextSearchAdapters),
      ...saved
        .filter(index => index.trackId === undefined)
        .flatMap(index => this.hydrateIndex(index) ?? []),
    ]) {
      const key = searchIndexKey(
        isStateTreeNode(conf) ? getSnapshot<LooseSearchIndex>(conf) : conf,
      )
      if (!aggregates.has(key)) {
        aggregates.set(key, conf)
      }
    }
    const listed = this.getTrackAdaptersWithAssembly(
      matches,
      session ? allSessionTracks(session) : [],
    )
    const listedIds = new Set(listed.map(({ trackId }) => trackId))
    // among hubs sharing a trackId the last wins, as it does among live ones
    const savedByTrack = new Map<string, TextSearchAdapterConfig>()
    for (const index of saved) {
      const { trackId } = index
      if (typeof trackId === 'string' && !listedIds.has(trackId)) {
        savedByTrack.set(trackId, index)
      }
    }
    return [
      ...[...aggregates.values()].map(conf => ({ conf })),
      ...listed,
      ...[...savedByTrack].flatMap(([trackId, index]) => {
        const conf = this.hydrateIndex(index)
        return conf ? [{ conf, trackId }] : []
      }),
    ]
  }

  // a hub's index is saved unvalidated, and one this JBrowse cannot build must
  // not stop the others answering
  private hydrateIndex(
    index: TextSearchAdapterConfig,
  ): AnyConfigurationModel | undefined {
    const { pluginManager } = this
    try {
      const configSchema = pluginManager.getTextSearchAdapterType(index.type)
        .configSchema as IAnyType
      return pluginManager.hydratedTrackConfig(configSchema, index, () => {
        const { trackId: _, ...conf } = index
        return configSchema.create(conf, { pluginManager })
      }) as AnyConfigurationModel
    } catch (e) {
      console.error(e)
      return undefined
    }
  }

  /** @deprecated `relevantIndexes` answers this */
  getAdaptersWithAssembly(
    matches: (names: string[] | undefined) => boolean,
    confs: AnyConfigurationModel[],
  ) {
    return confs.filter(c =>
      matches(readConfObject(c, 'assemblyNames') as string[] | undefined),
    )
  }

  /** @deprecated `relevantIndexes` answers this */
  getTrackAdaptersWithAssembly(
    matches: (names: string[] | undefined) => boolean,
    confs: AnyTrackConfig[],
  ) {
    return confs
      .filter(conf => {
        const adapter = currentTextSearch(
          isStateTreeNode(conf) ? getSnapshot(conf) : conf,
        )?.adapter
        const indexNames = isObject(adapter) ? adapter.assemblyNames : undefined
        return (
          !!adapter &&
          matches(
            Array.isArray(indexNames) && indexNames.length
              ? indexNames
              : getConfAssemblyNamesOrNone(conf),
          )
        )
      })
      .flatMap(track => {
        const live = isStateTreeNode(track)
          ? track
          : hydrateTrackConfig(this.pluginManager, track)
        const textSearch = live?.textSearch
        const conf = isObject(textSearch) ? textSearch.adapter : undefined
        return isConfigurationModel(conf)
          ? [{ conf, trackId: track.trackId }]
          : []
      })
  }

  /** @deprecated `searchIndexes` also says how many indexes answered or failed */
  async search(args: BaseTextSearchArgs, assemblyName: string) {
    return (await this.searchIndexes(args, assemblyName)).results
  }

  async searchIndexes(
    args: BaseTextSearchArgs,
    assemblyName: string,
  ): Promise<TextSearchReport> {
    const loaded = await this.loadTextSearchAdapters(assemblyName)
    const session = this.pluginManager.rootModel?.session
    const searched = await settle(
      loaded.values.map(async ({ adapter, trackId }) => {
        const found = await adapter.searchIndex(args)
        for (const result of found) {
          // a per-track index answers for its track, whether or not its
          // records name it — a UCSC hub's index holds only feature names
          result.trackId ??= trackId
          // an index built before a track was renamed names its old id
          if (session && result.trackId !== undefined) {
            result.trackId = canonicalTrackId(session, result.trackId)
          }
        }
        return found
      }),
      'text search adapter failed',
    )
    // checked here rather than only inside the adapters because settle drops an
    // abort thrown by one of them, which would otherwise land here as "no
    // results from that index" and rank the rest
    checkAbortSignal(args.signal)
    return {
      results: rankResults(searched.values.flat(), args.queryString),
      indexCount: loaded.values.length + loaded.failures.length,
      failures: [...loaded.failures, ...searched.failures],
    }
  }
}
