---
title: Text search adapters
description: Implement a custom backend for the search box
guide_category: Plugins
---

For a plugin author who wants the search box to look somewhere else, such as a
gene API or a database. For your own tracks you need no plugin:
`jbrowse text-index` [builds an index](/docs/config_guides/text_searching) that
JBrowse reads.

Extend `BaseAdapter`, implement `searchIndex()` returning `BaseResult[]`, give
the config an `assemblyNames` slot, and register the type in your plugin. The
search box ranks the results and navigates.

## The interface

Your adapter extends `BaseAdapter` and implements one method:

<!-- include: packages/core/src/data_adapters/BaseAdapter/BaseTextSearchAdapter.ts -->

```ts
import type BaseResult from '../../TextSearch/BaseResults.ts'
import type { BaseAdapter } from './BaseAdapter.ts'
import type { BaseTextSearchArgs } from './types.ts'

export interface BaseTextSearchAdapter extends BaseAdapter {
  searchIndex(args: BaseTextSearchArgs): Promise<BaseResult[]>
}
```

Everything the search box passes about the query is in that one argument:

<!-- include: packages/core/src/data_adapters/BaseAdapter/types.ts#textSearchArgs -->

```ts
export type SearchType = 'full' | 'prefix' | 'exact'

// Everything the search box hands an adapter. There is no result limit or page
// number here: an adapter returns everything it matched, and TextSearchManager
// ranks the merged results without filtering them, so any cap an adapter wants
// is its own to apply.
export interface BaseTextSearchArgs {
  queryString: string
  // 'exact' lets an adapter skip work that can only find inexact hits; either
  // way it marks each hit's `exact`, which is what the search box reads.
  // Nothing reads 'full'
  searchType?: SearchType
  signal?: AbortSignal
}
```

**Set `exact: true` on each result that matched the query exactly.** On Enter,
the exact hits win if there are any, so a gene's full name does not also offer
every longer name starting with it. One result navigates, and several open a
picker.

Only the adapter can tell what is exact, since a hit may have matched on an ID
or a description that its label does not show.

`searchType` is a hint. An adapter that ignores `'exact'` returns its prefix
hits too, and the search box still puts the exact one first.

**Set `names` when a feature has more than one.** List every name it goes by,
its own first. The search box ranks on them: a name the query spells whole, then
a later word of a name, then a name the query begins. A result without `names`
ranks on its `label`.

## Implementing the adapter

`JBrowse1TextSearchAdapter` is the smallest built-in and shows the whole
structure: a constructor that reads its config, a `searchIndex` that returns
`BaseResult[]`, and handling of `searchType === 'exact'`.

<!-- include: plugins/legacy-jbrowse/src/JBrowse1TextSearchAdapter/JBrowse1TextSearchAdapter.ts -->

```ts
import BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import { readConfObject } from '@jbrowse/core/configuration'
import { BaseAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

import HttpMap from './HttpMap.ts'

import type { IndexFile, SearchResults } from './HttpMap.ts'
import type { JBrowse1TextSearchAdapterConfig } from './configSchema.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  BaseTextSearchAdapter,
  BaseTextSearchArgs,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import type { getSubAdapterType } from '@jbrowse/core/data_adapters/dataAdapterCache'

// Uses index built by generate-names.pl
export default class JBrowse1TextSearchAdapter
  extends BaseAdapter<JBrowse1TextSearchAdapterConfig>
  implements BaseTextSearchAdapter
{
  httpMap: HttpMap

  constructor(
    config: JBrowse1TextSearchAdapterConfig,
    getSubAdapter?: getSubAdapterType,
    pluginManager?: PluginManager,
  ) {
    super(config, getSubAdapter, pluginManager)
    this.httpMap = new HttpMap({
      location: readConfObject(config, 'namesIndexLocation'),
      pluginManager,
    })
  }

  /**
   * Returns the contents of the file containing the query if it exists
   * else it returns empty
   * @param query - string query
   */
  async loadIndexFile(query: string): Promise<IndexFile> {
    return this.httpMap.getBucket(query)
  }

  async searchIndex(args: BaseTextSearchArgs) {
    const { searchType, queryString } = args
    const tracks = await this.httpMap.getTrackNames()
    const str = queryString.toLowerCase()
    const entries = await this.loadIndexFile(str)
    const results = entries[str]
    return results ? this.formatResults(results, tracks, searchType) : []
  }
  formatResults(results: SearchResults, tracks: string[], searchType?: string) {
    return [
      ...(searchType === 'exact'
        ? []
        : results.prefix.map(
            result =>
              new BaseResult({
                label: typeof result === 'object' ? result.name : result,
              }),
          )),
      // the bucket is keyed by the query, so everything in its `exact` list
      // matched it exactly — which is what lets a caller ask once rather than
      // asking for exact hits and then for all of them
      ...results.exact.map(
        ([name, trackIndex, , refName, start, end]) =>
          new BaseResult({
            locString: `${refName || name}:${Number(start) + 1}-${end}`,
            label: name,
            trackId: tracks[trackIndex],
            exact: true,
          }),
      ),
      // the index encodes an overflow bucket as a pseudo-hit; it is a message,
      // not a navigable location
    ].filter(result => result.getLabel() !== 'too many matches')
  }
}
```

For an API, `searchIndex` is a `fetch` of the endpoint in your config, with each
hit mapped to a `BaseResult`. You then need no constructor. If you write one,
pass its arguments to `super`.

Pass `args.signal` to the `fetch`. Every keystroke cancels the query before it,
and the search box does not report a cancelled one as an error.

## BaseResult fields

<!-- BEGIN GENERATED SEARCH_RESULT_FIELDS -->

<!-- prettier-ignore -->
| Field | Type | Purpose |
| --- | --- | --- |
| `label` (required) | `string` | primary display text, and the fallback for `displayString` |
| `displayString` | `string` | alternate display text; falls back to `label` |
| `names` | `string[]` | what the hit is found by, its own name first, which rank it against the query; `label` and `displayString` if absent |
| `locString` | `string` | where to navigate, e.g. `chr1:1000..2000`. A hit with neither this nor `results` is treated as a refName |
| `refName` | `string` | a refName to navigate to; `RefSequenceResult` reads it in place of `locString` |
| `trackId` | `string` | the track to open or highlight alongside the navigation |
| `results` | `BaseResult[]` | nested hits, shown as a disambiguation dialog instead of navigating |
| `exact` | `boolean` | this hit matched the query exactly, as the adapter judges it |

<!-- END GENERATED SEARCH_RESULT_FIELDS -->

## Configuration schema

<!-- include: plugins/legacy-jbrowse/src/JBrowse1TextSearchAdapter/configSchema.ts -->

````ts
import { ConfigurationSchema } from '@jbrowse/core/configuration'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config JBrowse1TextSearchAdapter
 * #trackType TextSearchAdapter
 * #fileFormat textsearch | JBrowse 1 names index | From JBrowse 1 `generate-names.pl`
 * Searches a names index written by JBrowse 1's `generate-names.pl`. The
 * `assemblyNames` slot lists the assemblies the index covers; the index itself
 * names the tracks each hit is in.
 *
 * #example
 * An entry in `aggregateTextSearchAdapters`, pointing at the `names/`
 * directory JBrowse 1's `generate-names.pl` wrote — so an existing instance's
 * search index is reused rather than rebuilt with `jbrowse text-index`:
 * ```js
 * {
 *   type: 'JBrowse1TextSearchAdapter',
 *   namesIndexLocation: { uri: 'https://example.com/jbrowse1/data/names/' },
 *   assemblyNames: ['hg19'],
 * }
 * ```
 */
const JBrowse1TextSearchAdapter = ConfigurationSchema(
  'JBrowse1TextSearchAdapter',
  {
    /**
     * #slot
     */
    namesIndexLocation: {
      type: 'fileLocation',
      defaultValue: { uri: '/volvox/names', locationType: 'UriLocation' },
      description: 'the location of the JBrowse1 names index data directory',
    },
    /**
     * #slot
     */
    assemblyNames: {
      type: 'stringArray',
      defaultValue: [],
      description: 'List of assemblies covered by text search adapter',
    },
  },
  {
    explicitlyTyped: true,
    closed: true,
    // v4 declared a `tracks` slot nothing read: the index's own track list
    // names each hit's track. It required `textSearchAdapterId`, its
    // identifier.
    retired: {
      tracks: () => ({}),
      textSearchAdapterId: () => ({}),
    },
  },
)

export interface JBrowse1TextSearchAdapterConfig extends Instance<
  typeof JBrowse1TextSearchAdapter
> {}

export default JBrowse1TextSearchAdapter
````

An aggregate index needs `assemblyNames`, since the search box asks only the
adapters that list the assembly on screen. A track's own index defaults to the
track's assemblies.

The `#config` / `#slot` JSDoc tags generate the published config page for the
adapter; they are optional.

## Plugin registration

<!-- include: plugins/trix/src/index.ts -->

```ts
import Plugin from '@jbrowse/core/Plugin'
import TextSearchAdapterType from '@jbrowse/core/pluggableElementTypes/TextSearchAdapterType'

import configSchema from './TrixTextSearchAdapter/configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class TrixPlugin extends Plugin {
  name = 'TrixPlugin'

  install(pluginManager: PluginManager) {
    pluginManager.addTextSearchAdapterType(() => {
      return new TextSearchAdapterType({
        name: 'TrixTextSearchAdapter',
        displayName: 'Trix text search adapter',
        configSchema,
        description: 'Trix text search adapter',
        getAdapterClass: () =>
          import('./TrixTextSearchAdapter/TrixTextSearchAdapter.ts').then(
            d => d.default,
          ),
      })
    })
  }
}
```

`getAdapterClass` is a dynamic import, so the adapter's code loads on the first
search.

## Config.json wiring

Add the adapter under `aggregateTextSearchAdapters` at the config root for
global search, or under a track's `textSearch` field for track-scoped search:

```json
{
  "aggregateTextSearchAdapters": [
    {
      "type": "MyTextSearchAdapter",
      "endpoint": "https://my-api.example.com/search",
      "assemblyNames": ["hg38"]
    }
  ]
}
```

Per-track:

```json
{
  "trackId": "myTrack",
  "textSearch": {
    "adapter": {
      "type": "MyTextSearchAdapter",
      "endpoint": "https://my-api.example.com/search",
      "assemblyNames": ["hg38"]
    }
  }
}
```

## See also

- [](/docs/developer_guides/creating_adapter)
- [](/docs/developer_guides/configuration_schema)
- Built-in adapter configs: [](/docs/config/trixtextsearchadapter),
  [](/docs/config/jbrowse1textsearchadapter) and
  [](/docs/config/bigbedtextsearchadapter)
- [](/docs/developer_guides/pluggable_elements)
