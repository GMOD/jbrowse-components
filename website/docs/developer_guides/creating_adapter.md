---
title: Custom adapters
description:
  Read data from custom file formats with feature, regions, or sequence adapters
guide_category: Plugins
---

For a plugin author with a file format or an API that JBrowse does not read. An
adapter fetches and parses the data and returns features, and the displays
JBrowse already has draw them. Check [](/docs/config_guides/file_types) first,
which lists every format JBrowse reads.

The common case takes three things: extend `BaseFeatureDataAdapter`, implement
`getRefNames()` and `getFeatures()`, and register the type in your plugin. To
draw the features differently, add
[a custom display](/docs/developer_guides/creating_display).

## Adapter types

<!-- BEGIN GENERATED ADAPTER_BASES -->

<!-- prettier-ignore -->
| Extend | You supply | It returns |
| --- | --- | --- |
| `BaseFeatureDataAdapter` | `getRefNames()`, `getFeatures()` | features overlapping a region — genes, reads, variants. The common case |
| `BaseRefNameAliasAdapter` | `getRefNameAliases()` | refName aliases, e.g. `chr1` for `1` |
| `BaseSequenceAdapter` | `getRefNames()`, `getFeatures()`, `getRegions()` | a region list plus the sequence for a queried region; extends the feature adapter |
| `BaseTextSearchAdapter` | `searchIndex()` | search-box hits out of a text index |
| `CytobandAdapter` | `getData()` | cytoband features for the ideogram |
| `RegionsAdapter` | `getRegions()` | which regions an assembly has, and how long each is |

<!-- END GENERATED ADAPTER_BASES -->

Two have a separate guide: [](/docs/developer_guides/refname_aliasing) and
[](/docs/developer_guides/creating_text_search_adapter).

## What a feature adapter implements

- **`getRefNames`** returns the chromosome names in the file, so JBrowse can
  match `1` in the file to `chr1` in the assembly. See
  [reference renaming](/docs/config_guides/assemblies/#configuring-reference-name-aliasing).
- **`getFeatures`** returns an rxjs stream of the features overlapping a region.
  Positions are 0-based and half-open.

Read a config slot with `this.getConf('slotName')`, which is typed when you
extend `BaseFeatureDataAdapter<MyAdapterConfig>` with the type from your
[config schema](/docs/developer_guides/configuration_schema). You need no
constructor unless the adapter sets up more state.

## A minimal adapter over an API

`configSchema.ts` declares the slots a user writes on the adapter:

```ts
import { ConfigurationSchema } from '@jbrowse/core/configuration'

import type { Instance } from '@jbrowse/mobx-state-tree'

const configSchema = ConfigurationSchema(
  'MyApiAdapter',
  { endpoint: { type: 'string', defaultValue: '' } },
  { explicitlyTyped: true },
)
export type MyApiAdapterConfig = Instance<typeof configSchema>
export default configSchema
```

The adapter reads them with `this.getConf`:

```ts
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import type { MyApiAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util'
import type { NoAssemblyRegion } from '@jbrowse/core/util/types'

interface Hit {
  id: string
  start: number
  end: number
  name: string
}

export default class MyApiAdapter extends BaseFeatureDataAdapter<MyApiAdapterConfig> {
  // the names the API uses; an empty list sends the assembly's own names
  async getRefNames() {
    return []
  }

  getFeatures(query: NoAssemblyRegion, opts: BaseOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const { refName, start, end } = query
      const url = `${this.getConf('endpoint')}?chr=${refName}&start=${start}&end=${end}`
      const response = await fetch(url, { signal: opts.signal })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${url}`)
      }
      const hits: Hit[] = await response.json()
      for (const { id, ...rest } of hits) {
        observer.next(new SimpleFeature({ uniqueId: id, refName, ...rest }))
      }
      observer.complete()
    }, opts.signal)
  }
}
```

- `uniqueId` has to be unique within the adapter and the same on every fetch.
- Call `observer.complete()`, or the track never finishes loading.
- Throw on failure. `ObservableCreate` passes the error on, and the track shows
  it.

## An adapter that loads a whole file

`Gff3Adapter` in full. It parses the file once, so `getFeatures` is a lookup:

<!-- include: plugins/gff3/src/Gff3Adapter/Gff3Adapter.ts -->

```ts
import { parseLinesLazy } from '@gmod/gff-nostream'
import {
  BaseFeatureDataAdapter,
  cachedSetup,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { fetchAndMaybeUnzip } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import {
  groupLinesByRef,
  makeFeatureIntervalTreeMap,
} from '@jbrowse/core/util/parseLineByLine'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { Gff3Feature } from '../Gff3Feature.ts'
import { circularLength, searchAcrossOrigin } from '../originSpanning.ts'
import { transcriptsOnce } from '../transcriptsOnce.ts'

import type { Gff3AdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature } from '@jbrowse/core/util/simpleFeature'
import type { NoAssemblyRegion } from '@jbrowse/core/util/types'

export default class Gff3Adapter extends BaseFeatureDataAdapter<Gff3AdapterConfig> {
  // the whole file is resident after one load, so the fetch/parse status comes
  // from inside the load itself rather than a label wrapped around it
  private loadData = cachedSetup({
    setup: async (opts: BaseOptions) => {
      const buffer = await fetchAndMaybeUnzip(
        openLocation(this.getConf('gffLocation'), this.pluginManager),
        opts,
      )

      const { headerLines, linesByRef } = groupLinesByRef(
        buffer,
        opts.statusCallback,
      )

      const intervalTreeMap = makeFeatureIntervalTreeMap(
        linesByRef,
        // lines are already split and comment/FASTA-filtered by
        // groupLinesByRef, so feed them straight to parseLinesLazy rather than
        // re-joining and re-splitting through parseStringSync.
        //
        // Lazy because the whole file stays resident for the session: leaving
        // column 9 as text rather than an object per attribute is what keeps
        // that resident set small (8.5x on GENCODE-shaped input), and the
        // render path reads only a handful of attributes anyway — see
        // Gff3Feature.
        //
        // The id the tree entry carries is minted here, beside the feature
        // rather than stamped onto it, so the parsed feature is the library's
        // shape and Gff3Feature serializes it identically for both adapters.
        (lines, refName) =>
          transcriptsOnce(parseLinesLazy(lines)).map((feature, i) => ({
            start: feature.start,
            end: feature.end,
            feature,
            uniqueId: `${refName}-${i}`,
          })),
        'Parsing GFF data',
      )

      const header = headerLines.join('\n')
      return { header, intervalTreeMap }
    },
  })

  public async getRefNames(opts: BaseOptions = {}) {
    const { intervalTreeMap } = await this.loadData(opts)
    return Object.keys(intervalTreeMap)
  }

  public async getHeader(opts: BaseOptions = {}) {
    const { header } = await this.loadData(opts)
    return header
  }

  public getFeatures(query: NoAssemblyRegion, opts: BaseOptions = {}) {
    // no try/catch: ObservableCreate forwards a rejected callback to
    // observer.error itself
    return ObservableCreate<Feature>(async observer => {
      const { intervalTreeMap } = await this.loadData(opts)
      const tree = intervalTreeMap[query.refName]?.(opts.statusCallback)
      if (tree) {
        const length = circularLength(
          tree.search([0, 1]).map(({ feature }) => feature),
        )
        for (const { feature, uniqueId } of searchAcrossOrigin(
          tree,
          query,
          length,
          opts.wholeAcrossOrigin,
        )) {
          observer.next(new Gff3Feature(feature, uniqueId))
        }
      }
      observer.complete()
    }, opts.signal)
  }
}
```

`cachedSetup` keeps the parse for every method that awaits it, and forgets a
failed one so the next call retries. An adapter that reads by range, such as BAM
or tabix, reads the index per query instead.

Larger example:
[`MCScanAnchorsAdapter`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/MCScanAnchorsAdapter/MCScanAnchorsAdapter.ts).

## Registering the adapter type

`BedGraphAdapter`'s registration is the whole file:

<!-- include: plugins/bed/src/BedGraphAdapter/index.ts -->

```ts
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'

import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function BedGraphAdapterF(pluginManager: PluginManager) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'BedGraphAdapter',
        displayName: 'BedGraph adapter',
        configSchema,
        getAdapterClass: () =>
          import('./BedGraphAdapter.ts').then(r => r.default),
      }),
  )
}
```

`getAdapterClass` returns a promise, so the parsing code loads when a track
first uses it.

The rest are optional:

- **`adapterMetadata`** controls the "Add track" form:
  - `category` groups the adapter in the dropdown, and `description` is the
    sentence under it.
  - `hiddenFromGUI` leaves it out, for an adapter only used inside another.
  - `alsoReads` is a `RegExp` of file names the form offers this adapter for,
    beside the one the extension picked. To have your adapter picked, use
    [`Core-guessAdapterForLocation`](/docs/developer_guides/extension_points#core-guessadapterforlocation).
  - `indexSuffixes` lists index files read beside the data file (`['.idx']` for
    `<file>.idx`), so a selection of files pairs the two.
- **`adapterCapabilities`** is a list of strings other code tests for, such as
  `'exportData'` (the VCF adapters) or `'hasResolution'` (BigWig).
- **`locationKey`** names the config slot holding the main file, so an import
  form can read it from a track's config.

To accept the short `{ type, uri }` config, declare a
[`preProcessSnapshot`](/docs/developer_guides/configuration_schema#defining-a-schema)
on the config schema.

## Reading another adapter

An adapter that wraps another gets it with `this.getSubAdapter`. That is
`async`, so call it from a method the others await, not from the constructor. It
returns the base type, so check what kind of adapter `dataAdapter` is.

For the reference sequence, list `READS_REFERENCE` (from
`@jbrowse/core/data_adapters/dataAdapterCache`) in `adapterCapabilities`, and
JBrowse hands the adapter the sequence of the assembly its track is shown on.
`getSequenceSubAdapter` reads it, so a track needs no `sequenceAdapter` setting:

<!-- include: plugins/gccontent/src/GCContentAdapter/GCContentAdapter.ts#subAdapter -->

```ts
public async configure() {
  // the assembly's sequence, unless the config names another one
  return getSequenceSubAdapter(this, this.getConf('sequenceAdapter'))
}
```

## Feature adapter API

### The region

`getFeatures(region, options)` takes a snapshot of this model:

<!-- include: packages/core/src/util/types/mst.ts#regionModel -->

```typescript
export const NoAssemblyRegion = types
  .model('NoAssemblyRegion', {
    refName: types.string,
    start: types.number,
    end: types.number,
    reversed: types.optional(types.boolean, false),
  })
  .actions(self => ({
    setRefName(newRefName: string): void {
      self.refName = newRefName
    },
  }))

export const Region = types.compose(
  'Region',
  NoAssemblyRegion,
  types.model({
    assemblyName: types.string,
  }),
)
```

`assemblyName` matters to an adapter over several assemblies, such as synteny.

To fetch the reference bases a CRAM or BAM needs, type the parameter
`AugmentedRegion` from `@jbrowse/core/util` and read `originalRefName`, the
chromosome's name in the assembly's FASTA. It is there **only when a rename
happened**, so fall back to `refName`.

### The options

A typical adapter passes on `signal`, `headers` and `statusCallback`, which
[reports progress](/docs/developer_guides/rpc_workers#status-callbacks). The
rest of `BaseOptions` are requests an adapter may ignore:

<!-- include: packages/core/src/data_adapters/BaseAdapter/types.ts#baseOptions -->

```typescript
export interface BaseOptions {
  signal?: AbortSignal
  bpPerPx?: number
  sessionId?: string
  // The single out-of-band status transport. A plain string is an indeterminate
  // phase label; a StatusWithProgress object adds a determinate fraction
  // (`current`/`total` are units-agnostic — bytes for a download, blocks for an
  // unzip, features for a scan). Adapters wrap the raw byte counts from the
  // index reader (@gmod/tabix, @gmod/bam, @gmod/cram) into this object form.
  statusCallback?: StatusCallback
  // What the adapter wants a reader told about this fetch that the features
  // cannot show — an index SNP no LD record names, say — appended here and
  // returned on the fetch's result to the display's corner notice.
  notices?: string[]
  // What the adapter read off the features it answers with that a reader needs
  // beside them — a GWAS region's top hit, say — written here under a name of
  // the adapter's own and returned on the fetch's result.
  facts?: Record<string, unknown>
  headers?: Record<string, string>
  // Which side of a pairing to answer getRefNames for; single-assembly
  // adapters ignore it.
  assemblyName?: string
  // Which level-of-detail tier to read, for adapters that expose more than one
  // (e.g. PIF's per-row CIGAR fine tier vs its no-CIGAR coarse tier). Absent, the
  // fine tier is served; adapters without tiering ignore it entirely.
  //
  // This is a *resolved* tier, never the user's 'auto' setting: resolving auto
  // needs a zoom, and it happens on the main thread in a display getter that
  // feeds the fetch cache key (`resolveLodTier` in @jbrowse/synteny-core).
  // Resolving it here instead hides a fetch input from that key, so a zoom
  // across the threshold could leave a view holding the wrong tier.
  lodTier?: LodTier
  // The lanes a multi-genome source is asked about, spelled as it spells them.
  // A source that declares its lanes (`headerLanes`) reads only these lanes'
  // files for its header and refNames as it does for its features; absent,
  // every lane.
  haplotypes?: string[]
  // "I read only top-level features", so an adapter may skip work that exists
  // to complete subfeature lists. A request, not an instruction: only the
  // adapter can tell whether its format's top-level set is even a function of the
  // lines it read — `Gff3TabixAdapter` honours it by dropping the redispatch
  // flanks, `GtfTabixAdapter` declines because it synthesizes genes from the
  // transcripts it fetched, and both say why at the call.
  //
  // Set by the pre-fetch density probe, which counts and draws nothing. Not a
  // rendering mode: a caller that will lay features out wants the whole tree.
  topLevelOnly?: boolean
  // "I read only names and lengths", so a `getContigs` may skip the index walk
  // that fills `hasData`. Set by `CoreGetContigs`, which every fetch waits on;
  // on a BAM of 200,000 contigs that walk costs most of a second.
  contigLengthsOnly?: boolean
  // "Nobody is waiting on this read yet": it starts a `cachedSetup` early for a
  // request that is coming, and does not keep one going once every caller that
  // was waiting on it has aborted.
  prewarm?: boolean
  // "I read one feature whole", so an adapter that cuts a feature crossing a
  // circular sequence's origin into two drawable pieces (`originCut`) answers
  // it uncut instead, in the file's coordinates, when either piece overlaps
  // the query. Set by the feature details fetch, and by "Save track data" for
  // a format that writes such a feature whole (GFF3, GenBank).
  wholeAcrossOrigin?: boolean
}
```

What a display returns from `rpcProps()` arrives here too, when its worker
method passes it on. A family of adapters declares a type for those settings, as
the synteny adapters do:

<!-- include: packages/synteny-core/src/comparativeOptions.ts#comparativeOptions -->

```typescript
export interface ComparativeOptions extends BaseOptions {
  // The assembly on the *other* side of a synteny band, set by the synteny
  // render RPC from the target view. Lets a multi-genome adapter (e.g.
  // PAFAdapter) whose config lists all N assemblies isolate the exact
  // pair a band draws — `assemblyName` alone can't, since one file backs every
  // pair. Pairwise adapters (which already know their pair) ignore it.
  targetAssemblyName?: string
  // This side of the band, when it is not the region's assembly: a region on
  // the anchor of a source that holds every lane inside the anchor's window (a
  // pangenome graph, indexed on its reference alone) asks for this lane and
  // `targetAssemblyName` aligned to each other, read inside that window. The
  // records are on this lane's coordinates. An adapter declares that it
  // serves these with the `lanePairsOnAnchor` capability, and such a source's
  // lanes name no changes or repeats in their headers (`namesLaneEvents`).
  queryAssemblyName?: string
  // Several `queryAssemblyName`/`targetAssemblyName` pairs on one anchor
  // window, answered together: a graph cuts the window once for all of them.
  // Each record's `assemblyName` and `mate.assemblyName` say which pair it
  // belongs to. An adapter declares that it serves these with the
  // `lanePairBatches` capability.
  lanePairs?: { queryAssemblyName: string; targetAssemblyName: string }[]
  // A multi-genome adapter answering a no-target query folds the pairs
  // anchored on one query feature into one feature with `mates: [...]`,
  // each mate with its own pairwise `orientation`, a gene table's mates taking
  // in the query genome's own copies. Absent, one `mate`-carrying feature per
  // pair.
  mateShape?: 'grouped'
  // Each alignment record comes back cut to the region that fetched it, on both
  // axes, with its alignment string dropped: a liftOver chain spans tens of Mb,
  // and a display fitting a lane to whole records saw 80x the window. Honoured
  // by `ComparativeAdapterBase.getFeaturesInMultipleRegions`, for records that
  // ARE alignments — a gene-pair table's rows are genes and stay whole.
  clipToRegion?: boolean
  // With `clipToRegion`, each clipped record is further cut at every insertion
  // or deletion of this many bp or more, into one record per gap-free run —
  // ids and `syntenyId` suffixed per run — so a display that draws a record as
  // one straight placement draws the runs the alignment actually has rather
  // than a ribbon across a 25 kb indel. Read off the alignment string the clip
  // walks anyway; a record with none is one run.
  splitAtGapBp?: number
  // With `clipToRegion`, each piece keeps its own stretch of the alignment as
  // packed ops in `alignmentOps`, for a display that draws the indels between
  // two lanes.
  keepAlignment?: boolean
  readsLanesAgainstAnchor?: true
}
```

## See also

- [](/docs/developer_guides/creating_display)
- [](/docs/developer_guides/creating_text_search_adapter)
- [](/docs/developer_guides/configuration_schema)
- [](/docs/developer_guides/rpc_workers)
- [](/docs/developer_guides/imports_and_reexports)
- [](/docs/developer_guides/pluggable_elements)
