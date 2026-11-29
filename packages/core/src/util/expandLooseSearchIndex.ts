import { fileNameOf, searchIndexAdapterTypeOf } from '@jbrowse/add-track-core'

/**
 * A search index as a config may write it: the whole adapter config, or just
 * the `.ix` that `jbrowse text-index` wrote, as a string or as `{ uri }`.
 */
export type LooseSearchIndex =
  | string
  | { uri: string; baseUri?: string; assemblyNames?: string[] }
  | { type: string; [key: string]: unknown }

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
