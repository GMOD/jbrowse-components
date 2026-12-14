import { Indexing } from '@jbrowse/core/ui/Icons'
import { isSupportedIndexingAdapter } from '@jbrowse/core/util'
import {
  getParent,
  getSnapshot,
  isStateTreeNode,
  types,
} from '@jbrowse/mobx-state-tree'
import {
  TrackMenuItemsSessionMixin,
  copyTrackSnapshot,
  trackActionItems,
} from '@jbrowse/product-core'
import {
  currentTextSearch,
  defaultAttributesToIndex,
} from '@jbrowse/text-indexing-core'

import type { DesktopRootModel } from '../rootModel/rootModel.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyTrackConfig } from '@jbrowse/core/configuration'
import type { MenuItem } from '@jbrowse/core/ui'
import type { TrackActionView } from '@jbrowse/core/util/types'
import type {
  BaseSession,
  SessionWithDrawerWidgets,
  SessionWithSessionTracks,
} from '@jbrowse/product-core'

type SessionBase = BaseSession &
  SessionWithSessionTracks &
  SessionWithDrawerWidgets

/**
 * #stateModel DesktopSessionTrackMenuMixin
 * Adds the desktop track menu to a session: Settings, Copy and Delete, plus
 * Index track for a track whose adapter supports text indexing.
 */
export function DesktopSessionTrackMenuMixin(pluginManager: PluginManager) {
  return types.compose(
    'DesktopSessionTrackMenuMixin',
    types.model({}).views(self => ({
      /**
       * #method
       * raw track actions (Settings, Copy, Delete, Index) without submenu wrapper
       */
      getTrackActions(
        trackConfig: AnyTrackConfig,
        view?: TrackActionView,
      ): MenuItem[] {
        const session = self as SessionBase
        // snapshot kept for the Index action's adapter/textSearch reads
        const base = structuredClone(
          isStateTreeNode(trackConfig) ? getSnapshot(trackConfig) : trackConfig,
        )
        return [
          ...trackActionItems({
            session,
            config: trackConfig,
            view,
            // desktop is always admin; copies go to the top level
            canEdit: true,
            makeCopy: () =>
              copyTrackSnapshot(trackConfig, { clearCategory: true }),
          }),
          ...(isSupportedIndexingAdapter(base.adapter?.type)
            ? [
                {
                  label: currentTextSearch(base)
                    ? 'Re-index track'
                    : 'Index track',
                  onClick: () => {
                    const rootModel = getParent<DesktopRootModel>(self)
                    const { trackId, name, assemblyNames } = base
                    const textSearch = currentTextSearch(base)
                    rootModel.jobsManager.queueJob({
                      trackId,
                      label: name,
                      attributes:
                        textSearch?.attributes ?? defaultAttributesToIndex,
                      exclude: textSearch?.excludeTypes,
                      assemblies: assemblyNames,
                    })
                  },
                  icon: Indexing,
                },
              ]
            : []),
        ]
      },
    })),
    TrackMenuItemsSessionMixin(pluginManager),
  )
}
