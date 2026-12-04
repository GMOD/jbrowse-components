import { getEnv, getSession } from '@jbrowse/core/util'
import {
  getEditableTrackConfigById,
  isSessionWithBaseTrackConfig,
} from '@jbrowse/core/util/types'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { getType, types } from '@jbrowse/mobx-state-tree'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

/**
 * #stateModel ConfigurationEditorWidget
 * Widget for a config's settings: a short form over the common ones and a JSON
 * editor over all of them. Holds the target configuration, whose edits the
 * session saves.
 */
export default function stateModelFactory(_pluginManager: PluginManager) {
  return types
    .model('ConfigurationEditorWidget', {
      id: ElementId,
      type: types.literal('ConfigurationEditorWidget'),
      /**
       * #property
       * the track whose working copy this edits, re-resolved on every read so
       * an undo that replaces the copy moves the editor with it
       */
      trackId: types.maybe(types.string),
    })
    .volatile(() => ({
      // a config the session cannot resolve by trackId, such as a track a
      // view holds inline
      inlineTarget: undefined as AnyConfigurationModel | undefined,
      // displayId of the display active in the view this editor was opened
      // from; the editor shows that display's settings
      expandedDisplayId: undefined as string | undefined,
    }))
    .views(self => ({
      /**
       * #getter
       */
      get target(): AnyConfigurationModel | undefined {
        return self.trackId === undefined
          ? self.inlineTarget
          : getEditableTrackConfigById(getSession(self), self.trackId)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the track's config as the session's base holds it (its config.json
       * entry, or the one the session added it with), which a slot's reset
       * returns to; undefined for an inline target
       */
      get base(): AnyConfigurationModel | undefined {
        const { target, trackId } = self
        const session = getSession(self)
        const saved =
          target &&
          trackId !== undefined &&
          isSessionWithBaseTrackConfig(session)
            ? session.baseTrackConfig(trackId)
            : undefined
        return saved && target
          ? (getType(target).create(
              saved,
              getEnv(target),
            ) as AnyConfigurationModel)
          : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * edit the working copy of `trackId`
       */
      setTrackId(trackId: string) {
        self.inlineTarget = undefined
        self.trackId = trackId
      },
      /**
       * #action
       * edit a config node directly
       */
      setTarget(newTarget: AnyConfigurationModel | undefined) {
        self.trackId = undefined
        self.inlineTarget = newTarget
      },
      setExpandedDisplayId(displayId: string | undefined) {
        self.expandedDisplayId = displayId
      },
    }))
}
