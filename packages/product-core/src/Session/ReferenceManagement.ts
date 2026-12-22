import { isSessionModelWithWidgets } from '@jbrowse/core/util'
import {
  findParent,
  getMembers,
  getParent,
  getSnapshot,
  getType,
  isModelType,
  isReferenceType,
  joinJsonPath,
  tryReference,
  tryResolve,
  types,
  walk,
} from '@jbrowse/mobx-state-tree'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { IAnyStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'

function pathsHolding(
  snapshot: unknown,
  ids: Set<string>,
  path: string[],
  out: string[],
) {
  if (snapshot && typeof snapshot === 'object') {
    for (const [key, value] of Object.entries(snapshot)) {
      if (typeof value === 'string' && ids.has(value)) {
        out.push(joinJsonPath(path))
      } else {
        pathsHolding(value, ids, [...path, key], out)
      }
    }
  }
}

interface TrackHider {
  hideTrack(trackId: string): unknown
}

export interface ReferringNode {
  node: IAnyStateTreeNode
  key: string
}

/**
 * #stateModel ReferenceManagementSessionMixin
 * Adds to a session a lookup of the views and widgets that refer to a track,
 * and an action that hides the track in those views and closes those widgets.
 */
export function ReferenceManagementSessionMixin(_pluginManager: PluginManager) {
  return types
    .model('ReferenceManagementSessionMixin', {})
    .views(self => ({
      /**
       * #method
       * Walk the tree once and map each requested trackId to the nodes holding a
       * `types.reference` that resolves to it (a view's track entry, a config
       * editor widget). The method matches track configs by trackId, not identity, so a
       * frozen base and its hydrated MST node compare equal. `walk` skips a
       * child nothing has read yet, so every node whose snapshot holds one of
       * the trackIds is resolved first.
       */
      getReferringMultiple(trackIds: string[]): Map<string, ReferringNode[]> {
        const ids = new Set(trackIds)
        const result = new Map<string, ReferringNode[]>()
        if (ids.size === 0) {
          return result
        }
        const paths: string[] = []
        pathsHolding(getSnapshot(self), ids, [], paths)
        for (const path of paths) {
          tryResolve(self, path)
        }
        walk(getParent(self), node => {
          if (isModelType(getType(node))) {
            for (const [key, value] of Object.entries(
              getMembers(node).properties,
            )) {
              if (isReferenceType(value)) {
                const id = tryReference(
                  () => node[key] as { trackId: string } | undefined,
                )?.trackId
                if (id !== undefined && ids.has(id)) {
                  const existing = result.get(id) ?? []
                  existing.push({ node, key })
                  result.set(id, existing)
                }
              }
            }
          }
        })
        return result
      },
    }))
    .views(self => ({
      /**
       * #method
       * The nodes currently referring to `trackId` (see getReferringMultiple).
       */
      getReferring(trackId: string): ReferringNode[] {
        return self.getReferringMultiple([trackId]).get(trackId) ?? []
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Remove `trackId` from everything showing it and close any config
       * editor widget open on it. A synteny track is hidden by its band, since
       * the view's own `hideTrack` reaches only the first. Runs immediately: the walk that
       * produced `referring` has finished, so mutating those views here is safe.
       */
      dereferenceTrack(trackId: string, referring: ReferringNode[]) {
        for (const { node } of referring) {
          const container = findParent(node, n => 'hideTrack' in n) as
            | TrackHider
            | undefined
          const widget =
            isSessionModelWithWidgets(self) && self.widgets.has(node.id)
          if (container) {
            container.hideTrack(trackId)
          } else if (widget) {
            self.hideWidget(node)
          } else {
            throw new Error(
              `node still refers to track ${trackId}: ${JSON.stringify(
                getSnapshot(node),
              )}`,
            )
          }
        }
      },
    }))
}

/** Session mixin MST type for a session that manages multiple views */
export type SessionWithReferenceManagementType = ReturnType<
  typeof ReferenceManagementSessionMixin
>

/** Instance of a session with MST reference management (`getReferring()`, `dereferenceTrack()`)  */
export type SessionWithReferenceManagement =
  Instance<SessionWithReferenceManagementType>
