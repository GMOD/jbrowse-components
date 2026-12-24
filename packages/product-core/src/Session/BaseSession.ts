import { readConfObject, setConf } from '@jbrowse/core/configuration'
import SnackbarModel from '@jbrowse/core/ui/SnackbarModel'
import { setNumberGrouping } from '@jbrowse/core/util'
import { freezeDeep } from '@jbrowse/core/util/freezeDeep'
import { isSameHighlight } from '@jbrowse/core/util/highlights'
import { isFeature, unwrapFeature } from '@jbrowse/core/util/simpleFeature'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { cast, getParent, types } from '@jbrowse/mobx-state-tree'
import { observable } from 'mobx'

import { applyDeveloperMode } from './developerMode.ts'
import { highlightBandsConfigSchema } from './highlightBandsConfigSchema.ts'

import type { HeldNode } from '../pruneUnbuildableNodes.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type TextSearchManager from '@jbrowse/core/TextSearch/TextSearchManager'
import type { BaseAssemblyConfigModel } from '@jbrowse/core/assemblyManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type RpcManager from '@jbrowse/core/rpc/RpcManager'
import type {
  AnimationMode,
  DialogComponentType,
  JBrowseConfigModel,
  RootConfigModel,
  TrackConfigChange,
} from '@jbrowse/core/util'
import type { HighlightType } from '@jbrowse/core/util/highlights'
import type { IAnyStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'
import type React from 'react'

function isAnimationMode(val: unknown): val is AnimationMode {
  return val === 'system' || val === 'enabled' || val === 'disabled'
}

/**
 * What a session may read off whichever root holds it: an app's
 * `BaseRootModel` or an embedded product's root. Anything only one of them has
 * is read through that root's own contract.
 */
export interface BaseSessionRoot {
  readonly jbrowse: JBrowseConfigModel
  readonly rpcManager: RpcManager
  readonly adminMode: boolean
  readonly textSearchManager: TextSearchManager
}

/**
 * #stateModel BaseSessionModel
 *
 * Holds a session's name, focused view, highlights and notifications. Every
 * product's session composes this model, so add to it with care.
 */
export function BaseSessionModel(_pluginManager: PluginManager) {
  const baseModel = types
    .model({
      /**
       * #property
       */
      id: ElementId,
      /**
       * #property
       */
      name: types.string,
      /**
       * #property
       * id of the view in focus
       */
      focusedViewId: types.maybe(types.string),
      /**
       * #property
       * translucent bands over genomic regions; every view draws the ones on
       * the assemblies it shows
       */
      highlights: types.stripDefault(
        types.array(types.frozen<HighlightType>()),
        [],
      ),
      /**
       * #property
       * how every view draws `highlights`, a [](/docs/config/highlightbands)
       * object: `{ show: false }` hides the bands, `{ labels: { show: false } }`
       * the text on them
       */
      highlightBands: types.stripDefault(highlightBandsConfigSchema, {}),
      /**
       * #property
       * views, tracks, displays and widgets `pruneUnbuildableNodes` took out of
       * the tree because this build has no plugin for their type, each with the
       * anchor that puts it back. No session code reads its contents, and
       * `pruneUnbuildableNodes` defines their structure.
       *
       * It is a **declared property** because MST drops undeclared snapshot
       * keys without error. Without this declaration the held nodes survive
       * the prune and are then discarded when `setSession` builds the tree,
       * while every unit test of the prune still passes.
       * `heldNodesSurviveTheSession.test.ts` tests that they survive.
       */
      heldForMissingPlugins: types.stripDefault(
        types.frozen<HeldNode[] | undefined>(),
        undefined,
      ),
    })
    .volatile(() => ({
      /**
       * #volatile
       * this is the globally "selected" object. can be anything. code that
       * wants to deal with this should examine it to see what kind of thing it
       * is.
       */

      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      selection: undefined as unknown,
      /**
       * #volatile
       * the track whose records the selected feature came from. A feature id
       * is unique only within its track, so a display matches the selection
       * against its own records only when this is its trackId
       */
      selectionTrackId: undefined as string | undefined,
      /**
       * #volatile
       * this is the globally "hovered" object. can be anything. code that
       * wants to deal with this should examine it to see what kind of thing it
       * is.
       */
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      hovered: undefined as unknown,
      /**
       * #volatile
       */
      queueOfDialogs: [] as [DialogComponentType, Record<string, unknown>][],
      /**
       * #volatile
       * runtime user-preference overrides keyed by preference id, resolved by
       * `getPreference` against the `configuration.preferences` admin defaults.
       * Empty here (config-only); products that let users edit preferences load
       * and persist these via localStorage. A runtime override map layered over
       * config defaults, kept off the snapshot since prefs are local UI.
       *
       * An `observable.map` (not a plain object reassigned wholesale) so each
       * preference is a separate tracked key: writing one (`setScrollZoom`) can't
       * invalidate a reader of another. A single spread-replaced object made
       * every setter wake every reader, so toggling scroll-to-zoom re-fetched
       * every track.
       *
       * `deep: false` keeps an object-valued preference a plain object rather
       * than a MobX Proxy, which V8's structured-clone serializer rejects. The
       * map still notifies per key on `set`, so shallow values lose no
       * reactivity — and nothing can mutate a preference in place, because
       * `setPreferenceOverride` freezes what it stores.
       */
      preferencesOverrides: observable.map<string, unknown>(undefined, {
        deep: false,
      }),
    }))
    .views(self => ({
      /**
       * #getter
       */
      get root(): BaseSessionRoot {
        return getParent<BaseSessionRoot>(self)
      },
      /**
       * #getter
       * `highlightBands.show`
       */
      get highlightsVisible(): boolean {
        return readConfObject(self.highlightBands, 'show')
      },
      /**
       * #getter
       * `highlightBands.labels.show`
       */
      get highlightLabelsVisible(): boolean {
        return readConfObject(self.highlightBands, ['labels', 'show'])
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get jbrowse(): JBrowseConfigModel {
        return self.root.jbrowse
      },
      /**
       * #getter
       */
      get rpcManager() {
        return self.root.rpcManager
      },
      /**
       * #getter
       */
      get configuration(): RootConfigModel {
        return this.jbrowse.configuration
      },
      /**
       * #getter
       */
      get adminMode() {
        return self.root.adminMode
      },

      /**
       * #getter
       */
      get textSearchManager() {
        return self.root.textSearchManager
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get assemblies(): BaseAssemblyConfigModel[] {
        return self.jbrowse.assemblies
      },
      /**
       * #getter
       */
      get DialogComponent() {
        return self.queueOfDialogs[0]?.[0]
      },
      /**
       * #getter
       */
      get DialogProps() {
        return self.queueOfDialogs[0]?.[1]
      },
    }))
    .views(self => ({
      /**
       * #method
       * the admin/embedder `configuration.preferences` value for a key, ignoring
       * any runtime override — i.e. what a reset falls back to
       */
      getPreferenceDefault(key: string): unknown {
        const root: AnyConfigurationModel = self.configuration
        return readConfObject(root, ['preferences', key])
      },
      /**
       * #method
       * resolved value of a user preference: a runtime override if the user set
       * one, otherwise the admin/embedder `configuration.preferences` default.
       * The override map is empty unless the product loads it (web/desktop).
       */
      getPreference(key: string): unknown {
        const override = self.preferencesOverrides.get(key)
        return override === undefined
          ? this.getPreferenceDefault(key)
          : override
      },
      /**
       * #method
       * every scalar preference override that currently differs from its
       * config/admin default, as `{ path, from, to }` rows whose path is the
       * override's own key. A scalar pref (animationMode, scrollZoom) whose
       * override equals the default is omitted, since reverting it is a no-op.
       */
      getPreferenceChanges(): TrackConfigChange[] {
        const changes: TrackConfigChange[] = []
        for (const [key, value] of self.preferencesOverrides.entries()) {
          const dflt = this.getPreferenceDefault(key)
          if (value !== dflt) {
            changes.push({
              path: [key],
              from: dflt,
              to: value,
            } as TrackConfigChange)
          }
        }
        return changes
      },
    }))
    .views(self => ({
      /**
       * #getter
       * resolved feature-layout animation mode (never undefined)
       */
      get animationMode(): AnimationMode {
        const mode = self.getPreference('animationMode')
        return isAnimationMode(mode) ? mode : 'enabled'
      },
      /**
       * #getter
       * resolved scroll-to-zoom preference. Global and personal (never shared in
       * a session snapshot); every wheel-zoom view reads this single value.
       */
      get scrollZoom(): boolean {
        return self.getPreference('scrollZoom') === true
      },
      /**
       * #getter
       * resolved thousand-separator preference. Read for display in the
       * Preferences dialog; the formatter itself reads a plain module variable
       * set at startup in each realm (see `setNumberGrouping`), because worker-
       * built strings can't see a main-thread observable.
       */
      get numberGrouping(): boolean {
        return self.getPreference('numberGrouping') !== false
      },
    }))
    .actions(self => ({
      afterAttach() {
        // push the admin/embedder default down to the formatter, which is a
        // plain module variable rather than an observable (see
        // `setNumberGrouping`). Embedded products stop here; web and desktop
        // compose PreferencesSessionMixin, whose own afterAttach runs after
        // this one and re-applies the value once the user's stored overrides
        // are loaded, so a user override still wins over the config default.
        setNumberGrouping(self.numberGrouping)
      },
      /**
       * #action
       * set the global selection, i.e. the globally-selected object. can be a
       * feature, a view, or any other object
       *
       * A feature is unwrapped on the way in, so app state holds no
       * jexlFeatureProxy. `isFeature` accepts a proxy, but on one `id` is a
       * data field rather than the method the Feature type promises — every
       * consumer doing `isFeature(selection) ? selection.id() : …` would throw.
       */
      setSelection(thing: unknown, trackId?: string) {
        self.selection = isFeature(thing) ? unwrapFeature(thing) : thing
        self.selectionTrackId = trackId
      },

      /**
       * #action
       * clears the global selection
       */
      clearSelection() {
        self.selection = undefined
        self.selectionTrackId = undefined
      },
      /**
       * #action
       */
      setHovered(thing: unknown) {
        self.hovered = thing
      },
      /**
       * #action
       */
      setHighlightsVisible(arg: boolean) {
        setConf(self.highlightBands, 'show', arg)
      },
      /**
       * #action
       */
      setHighlightLabelsVisible(arg: boolean) {
        setConf(self.highlightBands, ['labels', 'show'], arg)
      },
      /**
       * #action
       * an identical entry is not added twice, so a spec launched again does not
       * stack its bands. Adding shows the bands again, since a highlight made
       * while they are off would otherwise read as nothing happening
       */
      addHighlight(highlight: HighlightType) {
        if (!self.highlights.some(h => isSameHighlight(h, highlight))) {
          self.highlights.push(highlight)
        }
        setConf(self.highlightBands, 'show', true)
      },
      /**
       * #action
       */
      removeHighlight(highlight: HighlightType) {
        self.highlights.remove(highlight)
      },
      /**
       * #action
       */
      updateHighlight(old: HighlightType, updates: Partial<HighlightType>) {
        const idx = self.highlights.indexOf(old)
        if (idx !== -1) {
          self.highlights[idx] = { ...old, ...updates }
          setConf(self.highlightBands, 'show', true)
        }
      },
      /**
       * #action
       */
      setHighlights(highlights: HighlightType[]) {
        self.highlights = cast(highlights)
        if (highlights.length) {
          setConf(self.highlightBands, 'show', true)
        }
      },
      /**
       * #action
       * set a runtime user-preference override (see `getPreference`). Mutates
       * volatile state; products persist these to localStorage. An `undefined`
       * value deletes the key, so the store holds no dead keys that
       * `getPreference` would read as absent.
       */
      setPreferenceOverride(key: string, value: unknown) {
        if (value === undefined) {
          self.preferencesOverrides.delete(key)
        } else {
          // frozen because `deep: false` hands an object-valued preference
          // straight back out by reference, so the "nothing mutates a
          // preference in place" this store relies on is enforced rather than
          // assumed
          self.preferencesOverrides.set(key, freezeDeep(value))
        }
      },
      /**
       * #action
       * clear every runtime preference override at once, so each falls back to
       * its config/admin default. Backs the Preferences dialog "Reset to
       * defaults" button.
       */
      clearPreferenceOverrides() {
        self.preferencesOverrides.clear()
      },
      /**
       * #action
       * clear a single runtime preference override (see `getPreference`) so it
       * falls back to its config/admin default. Backs the per-entry reset in the
       * Preferences dialog "Reset to defaults" confirmation.
       */
      clearPreferenceOverride(key: string) {
        self.preferencesOverrides.delete(key)
      },
      /**
       * #action
       * set the global scroll-to-zoom preference (see the `scrollZoom` getter)
       */
      setScrollZoom(flag: boolean) {
        this.setPreferenceOverride('scrollZoom', flag)
      },
      /**
       * #action
       */
      setName(str: string) {
        self.name = str
      },
      /**
       * #action
       * `undefined` is "no view is focused", which the property can hold
       * (`types.maybe`). `takeOut` sets it when the focused view leaves the
       * session. Otherwise the dead id would match no view, since every
       * consumer compares `focusedViewId === view.id`, the focus ring would
       * vanish, and the id would persist into a saved or shared session.
       */
      setFocusedViewId(viewId: string | undefined) {
        self.focusedViewId = viewId
      },
      /**
       * #action
       * Dismiss the dialog on screen as the dialog's close button would, so a
       * dialog that settles a promise on close (an internet account's token
       * prompt) settles it, and drop it from the queue if it did not.
       */
      removeActiveDialog() {
        const active = self.queueOfDialogs[0]
        const close = active?.[1].handleClose
        if (typeof close === 'function') {
          close()
        }
        if (self.queueOfDialogs[0] === active) {
          self.queueOfDialogs = self.queueOfDialogs.slice(1)
        }
      },
      /**
       * #action
       */
      queueDialog<T extends DialogComponentType>(
        callback: (doneCallback: () => void) => [T, React.ComponentProps<T>],
      ) {
        // its own entry, not the head: a late second call must not close the
        // dialog queued behind it
        const entry: [DialogComponentType, Record<string, unknown>] = callback(
          () => {
            this.removeDialog(entry)
          },
        )
        self.queueOfDialogs = [...self.queueOfDialogs, entry]
      },
      /**
       * #action
       */
      removeDialog(entry: [DialogComponentType, Record<string, unknown>]) {
        self.queueOfDialogs = self.queueOfDialogs.filter(d => d !== entry)
      },
    }))

  return types.compose(baseModel, SnackbarModel()).actions(self => ({
    // after the compose rather than in the afterAttach above, because the
    // notices land in the snackbar this line is the first place to hold both
    // halves of. Web and desktop reach it a second time once the user's stored
    // overrides are loaded (`PreferencesSessionMixin`), and our MST fork
    // auto-chains both hooks.
    afterAttach() {
      applyDeveloperMode(self)
    },
  }))
}

/** Session mixin MST type for the most basic session */
export type BaseSessionType = ReturnType<typeof BaseSessionModel>

/** Instance of the most basic possible session */
export type BaseSession = Instance<BaseSessionType>

/** Type guard for BaseSession */
export function isBaseSession(thing: IAnyStateTreeNode): thing is BaseSession {
  return 'id' in thing && 'name' in thing && 'root' in thing
}
