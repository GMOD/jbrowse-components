import { fetchHostedConfig } from '@jbrowse/launch-args'
import { hostedComparative } from '@jbrowse/launch-args/hostedGenomes'

import type { JBrowseUrlOptions } from './url.ts'
import type { ComparativeRow } from '@jbrowse/launch-args'
import type { HostedConfig } from '@jbrowse/launch-args/hostedGenomes'

/** A synteny view or dotplot of genomes.jbrowse.org genomes, one row each. */
export interface HostedComparative {
  type: 'LinearSyntenyView' | 'DotplotView'
  rows: ComparativeRow[]
  /** each row's genome once */
  hosted: string[]
}

// The page reads one config, so another genome's gene-name search reaches it
// only on a track: the app also searches each session track's own index, and
// one of the genome's feature tracks carries it, unopened.
function searchCarrier(name: string, config: HostedConfig) {
  const textSearchAdapter = config.aggregateTextSearchAdapters?.find(a =>
    a.assemblyNames?.includes(name),
  )
  const track = config.tracks?.find(
    t => t.type === 'FeatureTrack' && t.assemblyNames?.includes(name),
  )
  return textSearchAdapter && track
    ? [{ ...track, textSearching: { textSearchAdapter } }]
    : []
}

/**
 * The page a hosted comparative view opens: the top row's genome as the
 * page's config, and a session spec adding the other genomes, their gene-name
 * search and each comparison that config lacks.
 */
export async function resolveHostedComparative(
  { type, rows, hosted }: HostedComparative,
  options: JBrowseUrlOptions,
): Promise<JBrowseUrlOptions> {
  const configs = new Map(
    await Promise.all(
      hosted.map(async name => [name, await fetchHostedConfig(name)] as const),
    ),
  )
  const { assemblies, tracks } = hostedComparative(rows, [], configs)
  const base = rows[0]!.assembly
  const baseTrackIds = new Set(
    (configs.get(base)?.tracks ?? []).map(t => t.trackId),
  )
  const { comparative: _, view, ...rest } = options
  return {
    ...rest,
    genome: base,
    spec: {
      sessionAssemblies: assemblies.filter(a => a.name !== base),
      sessionTracks: [
        ...tracks.filter(t => !baseTrackIds.has(t.trackId)),
        ...[...configs]
          .filter(([name]) => name !== base)
          .flatMap(([name, config]) => searchCarrier(name, config)),
      ],
      views: [
        {
          ...view,
          type,
          views: rows,
          tracks: tracks.map(t => t.trackId),
        },
      ],
    },
  }
}
