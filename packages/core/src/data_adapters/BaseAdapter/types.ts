import type { StatusCallback } from '../../util/progress.ts'

export type { ZoomRange } from './zoomRange.ts'

export type LodTier = 'fine' | 'coarse'

// #region baseOptions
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
// #endregion

// #region textSearchArgs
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
// #endregion
