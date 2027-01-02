import { indexGenbank } from './types/genbankAdapter.ts'
import { indexGff3 } from './types/gff3Adapter.ts'
import { indexGtf } from './types/gtfAdapter.ts'
import { indexVcf } from './types/vcfAdapter.ts'
import { indexableAdapters, trackIndexingPolicy } from './util.ts'

import type {
  Fetcher,
  Gff3IndexerOptions,
  IndexableFormat,
  IndexingPolicy,
  LocalPathLocation,
  Track,
  UriLocation,
} from './util.ts'

// per-track progress sink. Consumers render this however they like: the CLI
// draws a cli-progress bar, the desktop forwards it over RPC as a determinate
// status.
export interface TrackIndexProgress {
  onStart?: (totalBytes: number) => void
  onUpdate?: (processedBytes: number) => void
  /** `records` is how many the track added to the index */
  onDone?: (records: number) => void
}

/**
 * The location an indexable track is read from, as its adapter names it.
 * Undefined for an adapter the indexer cannot read.
 */
export function indexingLocation(track: Track) {
  const indexable = indexableAdapters[track.adapter?.type ?? '']
  // adapter[locationKey] is the canonical location object, e.g. gffGzLocation;
  // fall back to the adapter itself to support the shorthand where a bare `uri`
  // sits directly on the adapter
  return (
    indexable
      ? (track.adapter?.[indexable.locationKey] ?? track.adapter)
      : undefined
  ) as UriLocation | LocalPathLocation | undefined
}

/** {@link indexingLocation} as the local path or URL the indexer opens */
export function indexingSource(track: Track) {
  // a hand-written location may have no locationType, and the app then takes
  // its uri, else its localPath
  const loc = indexingLocation(track) as
    | {
        locationType?: string
        uri?: string
        baseUri?: string
        localPath?: string
      }
    | undefined
  return loc?.uri !== undefined && loc.locationType !== 'LocalPathLocation'
    ? loc.baseUri
      ? new URL(loc.uri, loc.baseUri).href
      : loc.uri
    : loc?.localPath
}

const noop = () => {}

function recordsOf(format: IndexableFormat, options: Gff3IndexerOptions) {
  if (format === 'gff3') {
    return indexGff3(options)
  } else if (format === 'gtf') {
    return indexGtf(options)
  } else if (format === 'genbank') {
    return indexGenbank(options)
  } else {
    return indexVcf(options)
  }
}

// Streams index records for a set of tracks, each read under its own policy
export async function* indexFiles({
  tracks,
  policy,
  outDir,
  makeProgress,
  checkAbort,
  fetcherFor,
}: {
  tracks: Track[]
  policy: IndexingPolicy
  outDir: string
  makeProgress?: (trackId: string) => TrackIndexProgress
  checkAbort?: () => void
  /** the fetch a track's remote file is read with; plain `fetch` if absent */
  fetcherFor?: (track: Track) => Fetcher | undefined
}) {
  for (const track of tracks) {
    checkAbort?.()
    const { adapter, trackId } = track
    const indexable = indexableAdapters[adapter?.type ?? '']
    if (indexable) {
      const inLocation = indexingSource(track)
      if (!inLocation) {
        throw new Error(`Track ${trackId} has no file that can be indexed`)
      }
      const progress = makeProgress?.(trackId)
      const { attributes, exclude, include } = trackIndexingPolicy(
        track,
        policy,
      )
      const common = {
        config: track,
        attributesToIndex: attributes,
        inLocation,
        outDir,
        onStart: progress?.onStart ?? noop,
        onUpdate: progress?.onUpdate ?? noop,
        checkAbort,
        fetcher: fetcherFor?.(track),
      }
      let count = 0
      for await (const record of recordsOf(indexable.format, {
        ...common,
        featureTypesToExclude: exclude,
        featureTypesToInclude: include,
      })) {
        count++
        yield record
      }
      progress?.onDone?.(count)
    }
  }
}
