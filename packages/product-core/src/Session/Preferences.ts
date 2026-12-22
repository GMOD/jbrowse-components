import {
  localStorageGetItem,
  localStorageSetItem,
  setNumberGrouping,
} from '@jbrowse/core/util'
import { freezeDeep } from '@jbrowse/core/util/freezeDeep'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { observe } from 'mobx'

import { BaseSessionModel } from './BaseSession.ts'
import { applyDeveloperMode } from './developerMode.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

const PREFS_KEY = 'jbrowsePreferences'

function loadStoredPreferences(): Record<string, unknown> {
  const stored = localStorageGetItem(PREFS_KEY)
  let result: Record<string, unknown> = {}
  if (stored) {
    try {
      const parsed: unknown = JSON.parse(stored)
      if (typeof parsed === 'object' && parsed !== null) {
        result = parsed as Record<string, unknown>
      }
    } catch {
      // malformed localStorage value; keep empty defaults
    }
  }
  return result
}

/**
 * #stateModel PreferencesSessionMixin
 *
 * Loads and saves a user's preference overrides (the BaseSession
 * `preferencesOverrides` volatile) in localStorage. Products that let users
 * edit preferences (web, desktop) compose it; embedded sessions omit it and
 * resolve preferences from the `configuration.preferences` admin defaults
 * only.
 */
export function PreferencesSessionMixin(pluginManager: PluginManager) {
  return types
    .compose(BaseSessionModel(pluginManager), types.model({}))
    .actions(self => ({
      afterAttach() {
        // the restore path bypasses `setPreferenceOverride`, so it freezes here
        // too; a key the config no longer declares is a retired preference
        const { preferences } = self.configuration
        const stored = Object.entries(loadStoredPreferences()).filter(
          ([key]) => key in preferences,
        )
        self.preferencesOverrides.replace(
          freezeDeep(Object.fromEntries(stored)),
        )
        // Applied once, here, rather than reactively: the same setting has to
        // hold in the RPC workers (which format tooltip strings from jexl
        // `mouseover` slots) and they only learn it at boot, so a live
        // main-thread update would leave the app formatted two ways at once.
        // The dialog says a reload is needed; this is where the reload lands.
        setNumberGrouping(self.numberGrouping)
        // and the same second pass for the developer-notice channel, whose
        // admin default BaseSession already read: a user's stored override is
        // only loaded a line above this
        applyDeveloperMode(self)
        // One key per write, into what is stored by then: another tab may have
        // saved a preference since, and another version one unknown to this one
        addDisposer(
          self,
          observe(self.preferencesOverrides, change => {
            const { [change.name]: _replaced, ...others } =
              loadStoredPreferences()
            localStorageSetItem(
              PREFS_KEY,
              JSON.stringify(
                change.type === 'delete'
                  ? others
                  : { ...others, [change.name]: change.newValue },
              ),
            )
          }),
        )
      },
    }))
}
