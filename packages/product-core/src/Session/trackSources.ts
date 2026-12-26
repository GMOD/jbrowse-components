import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { computed } from 'mobx'

import { isSessionWithConnections } from './Connections.ts'

import type { BaseAssemblyConfigModel } from '@jbrowse/core/assemblyManager'
import type {
  AnyTrackConfig,
  TrackConfigEntry,
} from '@jbrowse/core/configuration'
import type { ConnectionInstance } from '@jbrowse/core/util'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export function baseTracks(self: {
  jbrowse: { tracks: TrackConfigEntry[] }
}): TrackConfigEntry[] {
  return self.jbrowse.tracks
}

export function sessionEntries(self: { sessionTracks: IAnyStateTreeNode }) {
  return getSnapshot<TrackConfigEntry[]>(self.sessionTracks)
}

/**
 * Where a session finds the config an edit diffs against: its own tracks and
 * the config.json's, each assembly's sequence, and each connection's tracks.
 */
export function trackSources(
  self: IAnyStateTreeNode & {
    assemblies: BaseAssemblyConfigModel[]
    jbrowse: { tracks: TrackConfigEntry[] }
    sessionTracks: IAnyStateTreeNode
  },
) {
  const sequenceOwners = computed(
    () => [
      ...self.assemblies,
      ...('temporaryAssemblies' in self
        ? (self.temporaryAssemblies as BaseAssemblyConfigModel[])
        : []),
    ],
    { name: 'sequenceOwners' },
  )
  // Assembly sequences by trackId, which win over a track base of the same
  // id. The first assembly to claim an id keeps it, as in the
  // assemblyManager's name index
  const sequencesById = computed<Record<string, AnyTrackConfig>>(
    () => {
      const byId: Record<string, AnyTrackConfig> = {}
      for (const { sequence } of sequenceOwners.get()) {
        byId[sequence.trackId] ??= sequence
      }
      return byId
    },
    { name: 'sequencesById' },
  )
  // Each hub track's base by trackId: the copy kept of an opened one, else
  // the live connection's entry
  const connectionBasesById = computed<Map<string, TrackConfigEntry>>(
    () => {
      // both come from the connections mixin, which not every session
      // composes. connectionInstances is annotated because its element type
      // is a runtime-pluggable stateModel, so the guard can't infer it.
      const connectionInstances: ConnectionInstance[] =
        isSessionWithConnections(self) ? self.connectionInstances : []
      const connectionTrackConfigs = isSessionWithConnections(self)
        ? self.connectionTrackConfigs
        : {}
      return new Map([
        ...connectionInstances.flatMap(c =>
          c.tracks.map(t => [t.trackId, t] as const),
        ),
        ...Object.entries(connectionTrackConfigs).map(
          ([trackId, e]) => [trackId, e.config] as const,
        ),
      ])
    },
    { name: 'connectionBasesById' },
  )
  // The bases in `tracks` order, each id's base and each id's position.
  // A config.json that repeats an id resolves to its last entry.
  const baseIndex = computed(
    () => {
      const entries = sessionEntries(self)
      const sessionIds = new Set(entries.map(t => t.trackId))
      const list = [
        ...entries,
        ...baseTracks(self).filter(t => !sessionIds.has(t.trackId)),
      ]
      const byId = new Map<string, TrackConfigEntry>()
      const at = new Map<string, number>()
      for (let i = 0; i < list.length; i++) {
        const { trackId } = list[i]!
        byId.set(trackId, list[i]!)
        at.set(trackId, i)
      }
      return { list, byId, at }
    },
    { name: 'baseIndex' },
  )
  // Each track's `aliases`, mapped to its trackId
  const trackIdsByAlias = computed(
    () => {
      const byAlias = new Map<string, string>()
      for (const track of baseIndex.get().byId.values()) {
        for (const alias of track.aliases ?? []) {
          byAlias.set(alias, track.trackId)
        }
      }
      return byAlias
    },
    { name: 'trackIdsByAlias' },
  )
  return {
    sequenceOwners,
    sequencesById,
    connectionBasesById,
    baseIndex,
    trackIdsByAlias,
  }
}
