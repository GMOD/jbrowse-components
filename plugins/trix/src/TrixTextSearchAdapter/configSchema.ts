import { ConfigurationSchema, fillLocations } from '@jbrowse/core/configuration'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return typeof snap.uri === 'string'
    ? fillLocations(snap, {
        // `uri` points at the `.ix` file and the `.ixx` sits beside it (the
        // `jbrowse text-index` naming convention), so derive the pair
        ixLocation: {
          uri: snap.uri,
          baseUri: snap.baseUri,
        },
        ixxLocation: {
          uri: `${snap.uri}x`,
          baseUri: snap.baseUri,
        },
      })
    : snap
}

/**
 * #config TrixTextSearchAdapter
 * #trackType TextSearchAdapter
 * #fileFormat textsearch | Trix index (.ix/.ixx) | Built by `jbrowse text-index`
 * Looks up search-box terms in a Trix index (`.ix` and `.ixx`) built by
 * `jbrowse text-index`.
 *
 * #example
 * `jbrowse text-index` writes this entry into `aggregateTextSearchAdapters` for
 * you. The `uri` shorthand points at the `.ix` and the sibling `.ixx` is derived
 * from it, so the pair only needs spelling out when they are named against
 * convention. Written by hand, the string `'trix/hg38.ix'` is the whole entry,
 * the same as `{ uri: 'trix/hg38.ix' }`: a `.ix` implies this type, and
 * `assemblyNames` defaults to the track's own for a per-track index or to the
 * config's one assembly.
 * ```js
 * {
 *   type: 'TrixTextSearchAdapter',
 *   uri: 'trix/hg38.ix',
 *   assemblyNames: ['hg38'],
 * }
 * ```
 */
const TrixTextSearchAdapter = ConfigurationSchema(
  'TrixTextSearchAdapter',
  {
    /**
     * #slot
     * location of the Trix `.ix` index written by `jbrowse text-index`: the
     * sorted term-to-feature table the search box reads.
     */
    ixLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: 'out.ix',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * location of the `.ixx` prefix index, which records where in the `.ix`
     * each prefix begins, so a lookup takes a couple of range requests instead
     * of a download of the whole index.
     */
    ixxLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: 'out.ixx',
        locationType: 'UriLocation',
      },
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
    // v4's `jbrowse text-index` wrote the id and the `_meta.json` location
    // into every entry, beside v4's `tracks` slot. Nothing reads any of them:
    // the search manager caches an adapter by a hash of its config. v5's CLI
    // still writes the id, which v4 requires to load the entry. v4 spelt
    // the two locations `ixFilePath` and `ixxFilePath`.
    retired: {
      ixFilePath: ixLocation => ({ ixLocation }),
      ixxFilePath: ixxLocation => ({ ixxLocation }),
      textSearchAdapterId: () => ({}),
      metaFilePath: () => ({}),
      tracks: () => ({}),
    },
    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config: `uri` points at the `.ix` file and
     * the sibling `.ixx` is derived from it (the `jbrowse text-index` naming
     * convention):
     * ```json
     * {
     *   "type": "TrixTextSearchAdapter",
     *   "uri": "file.ix",
     *   "assemblyNames": ["hg19"]
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export interface TrixTextSearchAdapterConfig extends Instance<
  typeof TrixTextSearchAdapter
> {}

export default TrixTextSearchAdapter
