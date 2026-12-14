import {
  retiredTextSearchMembers,
  retiredTrackTextSearchKeys,
} from '@jbrowse/add-track-core'

export interface UriLocation {
  uri: string
  locationType: 'UriLocation'
}

export interface LocalPathLocation {
  localPath: string
  locationType: 'LocalPathLocation'
}

type Loc = UriLocation | LocalPathLocation

export interface Gff3TabixAdapter {
  type: 'Gff3TabixAdapter'
  gffGzLocation: Loc
}

export interface Gff3Adapter {
  type: 'Gff3Adapter'
  gffLocation: Loc
}

export interface GtfAdapter {
  type: 'GtfAdapter'
  gtfLocation: Loc
}

export interface VcfTabixAdapter {
  type: 'VcfTabixAdapter'
  vcfGzLocation: Loc
}

export interface VcfAdapter {
  type: 'VcfAdapter'
  vcfLocation: Loc
}

/**
 * A track's `textSearch` settings, as a config file spells them, its search
 * index typed `A`.
 */
export interface TextSearch<A = unknown> {
  attributes?: string[]
  excludeTypes?: string[]
  includeTypes?: string[]
  adapter?: A
  [key: string]: unknown
}

export interface Track<A = unknown> {
  type?: string
  adapter?: { type: string; [key: string]: unknown }
  textSearch?: TextSearch<A>
  /** v4's spelling of `textSearch`, which `currentTextSearch` reads */
  textSearching?: Record<string, unknown>
  /** v1.3's spelling of `textSearch.adapter` */
  textSearchAdapter?: unknown
  /** v1.3's spelling of `textSearch.attributes` */
  textSearchIndexingAttributes?: unknown
  metadata?: {
    // when true, `jbrowse text-index` always skips this track (declarative
    // equivalent of passing its trackId to --excludeTracks)
    skipTextIndex?: boolean
    [key: string]: unknown
  }
  name?: string
  assemblyNames?: string[]
  trackId: string
  category?: string[]
  description?: string
}

export const defaultAttributesToIndex = [
  'Name',
  'ID',
  'symbol',
  'gene',
  'locus_tag',
]
export const defaultFeatureTypesToExclude = ['exon', 'CDS']

/** What an index reads out of a track's features. */
export interface IndexingPolicy {
  attributes: string[]
  /**
   * feature types to skip (GFF3 only). Absent skips the
   * `defaultFeatureTypesToExclude` rows that have a parent, and keeps one with
   * none, which is the gene itself. See indexGff3
   */
  exclude?: string[]
  /**
   * the only feature types to index, narrowed by `exclude` (GFF3 only). Absent
   * or empty means no allow list, never "index nothing". See indexGff3
   */
  include?: string[]
}

export const defaultIndexingPolicy: IndexingPolicy = {
  attributes: defaultAttributesToIndex,
}

const textSearchRenames: Record<string, string> = retiredTextSearchMembers
const trackKeyRenames: Record<string, string> = retiredTrackTextSearchKeys

/** The keys a track has spelt its text search settings under, by release. */
export interface TextSearchSpellings<A = unknown> {
  textSearch?: TextSearch<A>
  /** v4's spelling of `textSearch` */
  textSearching?: Record<string, unknown>
  /** v1.3's spelling of `textSearch.adapter` */
  textSearchAdapter?: unknown
  /** v1.3's spelling of `textSearch.attributes` */
  textSearchIndexingAttributes?: unknown
}

// `bag`'s members under their current names, a current name winning over the
// old one beside it; the members `renames` does not name stay when `keep`
function inCurrentNames(
  bag: object | undefined,
  renames: Record<string, string>,
  keep: boolean,
) {
  const entries = Object.entries(bag ?? {})
  return {
    ...Object.fromEntries(
      entries.flatMap(([key, value]) =>
        Object.hasOwn(renames, key) ? [[renames[key], value]] : [],
      ),
    ),
    ...Object.fromEntries(
      keep ? entries.filter(([key]) => !Object.hasOwn(renames, key)) : [],
    ),
  }
}

/**
 * A raw track entry's `textSearch`, with v4's `textSearching` and v1.3's
 * track-level keys read in under the current names, as the app's `retired`
 * lift loads them: each member whole, the newest spelling winning.
 */
export function currentTextSearch<A>(
  track: TextSearchSpellings<A>,
): TextSearch<A> | undefined {
  const { textSearch, textSearching } = track
  const v13 = inCurrentNames(track, trackKeyRenames, false)
  return textSearch || textSearching || Object.keys(v13).length
    ? {
        ...v13,
        ...inCurrentNames(textSearching, textSearchRenames, true),
        ...inCurrentNames(textSearch, textSearchRenames, true),
      }
    : undefined
}

/** `track` respelt, its older text search keys folded into `textSearch`. */
export function withCurrentTextSearch<A, T extends Track<A>>(track: T) {
  const {
    textSearching,
    textSearchAdapter,
    textSearchIndexingAttributes,
    ...rest
  } = track
  const textSearch = currentTextSearch(track)
  return textSearch ? { ...rest, textSearch } : track
}

/** The policy `track` is indexed under: its own settings, else the run's. */
export function trackIndexingPolicy(
  track: Track,
  run: IndexingPolicy,
): IndexingPolicy {
  const textSearch = currentTextSearch(track)
  return {
    attributes: textSearch?.attributes ?? run.attributes,
    exclude: textSearch?.excludeTypes ?? run.exclude,
    include: textSearch?.includeTypes ?? run.include,
  }
}

export {
  type IndexableFormat,
  indexableAdapters,
  isSupportedIndexingAdapter,
} from '@jbrowse/add-track-core'

/**
 * How a remote file is fetched: plain `fetch` unless the caller has one that
 * signs the request, as JBrowse Desktop does for a file behind a sign-in.
 */
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

export interface IndexerOptions {
  config: { trackId: string }
  attributesToIndex: string[]
  inLocation: string
  outDir: string
  onStart: (totalBytes: number) => void
  onUpdate: (progressBytes: number) => void
  // throttled cancellation check; throws to abort the index mid-stream
  checkAbort?: () => void
  fetcher?: Fetcher
}

export interface Gff3IndexerOptions extends IndexerOptions {
  featureTypesToExclude?: string[]
  // When non-empty, ONLY these feature types are indexed, and
  // featureTypesToExclude narrows that set further. See indexGff3 for why an
  // allow list is not the same question as the deny list.
  featureTypesToInclude?: string[]
}

/**
 * One line of ixIxx input: the record a search hit hands back —
 * `["loc"|"trackId"|"attr"|...]`, fields URI-encoded so neither a comma nor a
 * space can split it — then the words the hit is found by. ixIxx splits words
 * on whitespace only, so a comma-joined list is split here to make each item
 * searchable. TrixTextSearchAdapter reads the record back.
 */
export function trixLine(loc: string, trackId: string, attrs: string[]) {
  const fields = [loc, trackId, ...attrs].map(f => `"${encodeURIComponent(f)}"`)
  const words = new Set(attrs.flatMap(a => a.split(/[\s,]+/)).filter(Boolean))
  return `[${fields.join('|')}] ${[...words].join(' ')}\n`
}

export function decodeURIComponentNoThrow(uri: string) {
  try {
    return decodeURIComponent(uri)
  } catch {
    return uri
  }
}
