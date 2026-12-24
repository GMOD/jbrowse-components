import { fileNameOf, searchIndexAdapterTypeOf } from '@jbrowse/add-track-core'

/**
 * A search index as a config may write it: the whole adapter config, or just
 * the `.ix` that `jbrowse text-index` wrote, as a string or as `{ uri }`.
 */
export type LooseSearchIndex =
  | string
  | { uri: string; baseUri?: string; assemblyNames?: string[] }
  | { type: string; [key: string]: unknown }

export interface TextSearchAdapterConfig {
  type: string
  [key: string]: unknown
}

/**
 * Fill in what a search index written short leaves out: a string is its `uri`,
 * `type` comes from a `uri` naming a `.ix`, and `assemblyNames` from the caller
 * — the track's own for a per-track index, or a config's only assembly. A key
 * already written is kept.
 */
export function expandLooseSearchIndex(
  snap: unknown,
  assemblyNames?: unknown,
): unknown {
  const index = typeof snap === 'string' ? { uri: snap } : snap
  if (typeof index !== 'object' || index === null || Array.isArray(index)) {
    return snap
  }
  const entry = index as Record<string, unknown>
  const guessedType =
    entry.type === undefined && typeof entry.uri === 'string'
      ? searchIndexAdapterTypeOf(fileNameOf(entry.uri))
      : undefined
  const fillNames =
    entry.assemblyNames === undefined &&
    Array.isArray(assemblyNames) &&
    assemblyNames.length > 0
  return guessedType || fillNames || index !== snap
    ? {
        ...entry,
        ...(guessedType ? { type: guessedType } : {}),
        ...(fillNames ? { assemblyNames } : {}),
      }
    : snap
}

/**
 * A config's `aggregateTextSearchAdapters`, each expanded. What still names no
 * adapter type cannot be constructed, so it is dropped.
 */
export function expandSearchIndexes(
  indexes: unknown[] = [],
  assemblyNames?: string[],
) {
  return indexes
    .map(index => expandLooseSearchIndex(index, assemblyNames))
    .filter(
      (a): a is TextSearchAdapterConfig =>
        typeof (a as { type?: unknown } | undefined)?.type === 'string',
    )
}

/**
 * A search index is the trix file it reads, so a host's entry naming the same
 * file replaces the hub's, however each spells it: a hub's relative `.ix` is
 * resolved against its `baseUri`. An index with no trix file is only ever
 * itself.
 */
export function searchIndexKey(entry: LooseSearchIndex) {
  if (typeof entry === 'string') {
    return entry
  }
  const { uri, baseUri, ixLocation } = entry as {
    uri?: string
    baseUri?: string
    ixLocation?: { uri?: string; baseUri?: string; localPath?: string }
  }
  return ixLocation?.uri !== undefined
    ? resolved(ixLocation.uri, ixLocation.baseUri)
    : (ixLocation?.localPath ??
        (uri !== undefined ? resolved(uri, baseUri) : entry))
}

function resolved(uri: string, baseUri?: string) {
  try {
    return baseUri ? new URL(uri, baseUri).href : uri
  } catch {
    return uri
  }
}
