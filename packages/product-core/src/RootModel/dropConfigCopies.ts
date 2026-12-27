import { isPlainObject } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import type { JBrowseConfigModel } from '@jbrowse/core/util'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

type Entry = Record<string, unknown>

interface SequenceTrack {
  trackId: string
  displays?: { type: string; displayId: string }[]
}

// The ids of `copy`'s sequence track and its displays, mapped to `conf`'s
function sequenceIdMap(copy: Entry, conf: Entry): [string, string][] {
  if (!isPlainObject(copy.sequence) || !isPlainObject(conf.sequence)) {
    return []
  }
  const from = copy.sequence as unknown as SequenceTrack
  const to = conf.sequence as unknown as SequenceTrack
  return [
    [from.trackId, to.trackId],
    ...(from.displays ?? []).flatMap(({ type, displayId }) => {
      const match = to.displays?.find(d => d.type === type)
      return match ? [[displayId, match.displayId] as [string, string]] : []
    }),
  ]
}

const ID_KEYS = new Set(['configuration', 'trackId', 'displayId'])

// `trackConfigDeltas` is keyed by trackId, hence the keys as well
function withIdsRenamed(value: unknown, ids: Map<string, string>): unknown {
  if (Array.isArray(value)) {
    return value.map(v => withIdsRenamed(v, ids))
  }
  return isPlainObject(value)
    ? Object.fromEntries(
        Object.entries(value).map(([key, v]) => [
          ids.get(key) ?? key,
          ID_KEYS.has(key) && typeof v === 'string'
            ? (ids.get(v) ?? v)
            : withIdsRenamed(v, ids),
        ]),
      )
    : value
}

/**
 * A session snapshot without the assemblies and connections the config also
 * has. The assembly manager uses only the first assembly with a name, and a
 * second would still be listed. The add actions refuse a duplicate;
 * this is for a snapshot, whose config may have gained the entry since it was
 * saved. The Add genome form mints a sequence trackId per copy, so open
 * sequence tracks and their edits move to the config's ids.
 */
export function dropConfigCopies(
  snapshot: Entry,
  { assemblies, connections }: JBrowseConfigModel,
): Entry {
  const ids = new Map<string, string>()
  // the session's own definitions, which keep the ids they have
  const own: Entry = { sessionTracks: snapshot.sessionTracks }
  const sources: [string, string, IAnyStateTreeNode[]][] = [
    ['sessionAssemblies', 'name', assemblies],
    ['temporaryAssemblies', 'name', assemblies],
    ['sessionConnections', 'connectionId', connections],
  ]
  for (const [key, id, configured] of sources) {
    own[key] = (snapshot[key] as Entry[] | undefined)?.filter(entry => {
      const conf = configured.find(c => c[id] === entry[id])
      if (conf) {
        for (const [from, to] of sequenceIdMap(entry, getSnapshot(conf))) {
          ids.set(from, to)
        }
      }
      return !conf
    })
  }
  return {
    ...(ids.size > 0 ? (withIdsRenamed(snapshot, ids) as Entry) : snapshot),
    ...own,
  }
}
