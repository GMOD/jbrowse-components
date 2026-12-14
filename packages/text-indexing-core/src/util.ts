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

const retiredTextSearchMembers: Record<string, string> = {
  indexingAttributes: 'attributes',
  indexingFeatureTypesToExclude: 'excludeTypes',
  indexingFeatureTypesToInclude: 'includeTypes',
  textSearchAdapter: 'adapter',
}

/**
 * A raw track entry's `textSearch`, with a v4 `textSearching` read in member
 * by member under the current names, the current spelling winning, as the
 * app's `retired` lift loads it.
 */
export function currentTextSearch<A>({
  textSearch,
  textSearching,
}: {
  textSearch?: TextSearch<A>
  textSearching?: Record<string, unknown>
}): TextSearch<A> | undefined {
  return textSearching
    ? {
        ...Object.fromEntries(
          Object.entries(textSearching).map(([key, value]) => [
            retiredTextSearchMembers[key] ?? key,
            value,
          ]),
        ),
        ...textSearch,
      }
    : textSearch
}

/** `track` respelt, its v4 `textSearching` folded into `textSearch`. */
export function withCurrentTextSearch<A, T extends Track<A>>(track: T) {
  const { textSearching, ...rest } = track
  return textSearching
    ? { ...rest, textSearch: currentTextSearch(track) }
    : track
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
