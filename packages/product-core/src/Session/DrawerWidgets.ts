import { isConfigurationModel } from '@jbrowse/core/configuration'
import {
  getEnv,
  localStorageGetItem,
  localStorageSetItem,
  scheduleDetachedDestroy,
} from '@jbrowse/core/util'
import { sameItems } from '@jbrowse/core/util/sameStrings'
import { getEditableTrackConfigById } from '@jbrowse/core/util/types'
import { applySnapshot, detach, isAlive, types } from '@jbrowse/mobx-state-tree'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { DrawerPosition, Widget } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'

const minDrawerWidth = 128
const minMainWidth = 150

const drawerPositions = ['left', 'right'] as const

// localStorage holds whatever a previous version, another tab, or a hand-edit
// left there, and `drawerPosition` is now an enumeration that throws on a value
// outside the set.
function storedDrawerPosition(): DrawerPosition {
  const stored = localStorageGetItem('drawerPosition')
  return drawerPositions.find(position => position === stored) ?? 'right'
}

// The side is the browser's, so a session snapshot coming in cannot set it:
// an undo applies a snapshot that never holds it, and would move it back.
function withoutDrawerPosition<S extends { drawerPosition?: unknown }>({
  drawerPosition,
  ...rest
}: S) {
  return rest
}

// The one clamp both resize paths share. `drawerWidth` is a
// `types.refinement(types.integer, >= minDrawerWidth)`, so the three things this
// does are load-bearing rather than cosmetic — MST throws on an assignment that
// misses either bound:
//
// - Rounded, because a drag delta is fractional whenever `clientX` is (browser
//   zoom, fractional devicePixelRatio, pen/touch), and ResizeHandle passes that
//   delta straight through.
// - Bounded by the width the drawer and the main area actually share, which the
//   caller measures. `window.innerWidth` is the default and is right only for a
//   full-window app: an embedded view is whatever box the host gave it, and
//   clamping a 600px embed's drawer against a 1600px window let a drag collapse
//   the view beside it to nothing and overflow the embed.
// - The minimum applied *last*, because a container narrower than
//   minDrawerWidth + minMainWidth has no width satisfying both bounds. The
//   floor has to win there; the drawer simply crowds the main area.
function clampDrawerWidth(width: number, availableWidth: number) {
  const max = availableWidth - minMainWidth
  return Math.max(minDrawerWidth, Math.min(Math.round(width), max))
}

// the part of a session snapshot `restoreWidgets` reads, each absent when empty
interface DrawerSnapshot {
  widgets?: Record<string, unknown>
  activeWidgets?: Record<string, unknown>
}

// what `editConfiguration` calls on the config plugin's editor widget
interface ConfigurationEditor extends Widget {
  setTrackId(trackId: string): void
  setTarget(target: AnyConfigurationModel | undefined): void
  setExpandedDisplayId(displayId: string | undefined): void
}

function isConfigurationEditor(widget: Widget): widget is ConfigurationEditor {
  return 'setTrackId' in widget && 'setTarget' in widget
}

/**
 * #stateModel DrawerWidgetSessionMixin
 * Adds the widget drawer to a session: the open widgets, which one is
 * showing, and the drawer's side, width and minimized state.
 */
export function DrawerWidgetSessionMixin(pluginManager: PluginManager) {
  const widgetStateModelType = pluginManager.pluggableMstType(
    'widget',
    'stateModel',
  )
  type WidgetStateModel = Instance<typeof widgetStateModelType>
  return types
    .model({
      /**
       * #property
       */
      drawerPosition: types.optional(
        types.enumeration<DrawerPosition>('DrawerPosition', [
          ...drawerPositions,
        ]),
        storedDrawerPosition,
      ),
      /**
       * #property
       */
      drawerWidth: types.stripDefault(
        types.refinement(types.integer, width => width >= minDrawerWidth),
        384,
      ),
      /**
       * #property
       */
      widgets: types.stripDefault(types.map(widgetStateModelType), {}),
      /**
       * #property
       */
      activeWidgets: types.stripDefault(
        types.map(
          types.safeReference(widgetStateModelType, {
            acceptsUndefined: false,
          }),
        ),
        {},
      ),

      /**
       * #property
       */
      minimized: types.stripDefault(types.boolean, false),
    })
    .views(self => ({
      /**
       * #getter
       */
      get visibleWidget(): Widget | undefined {
        if (isAlive(self)) {
          // returns most recently added item in active widgets
          return [...self.activeWidgets.values()].at(-1)
        }
        return undefined
      },
    }))
    .volatile(() => ({
      /**
       * #volatile
       * true while the visible widget is shown in a modal dialog instead of the
       * drawer. Volatile because a restored session that opened straight into a
       * modal, with no drawer behind it, is disorienting
       */
      poppedOut: false,
      /**
       * #volatile
       * set by a host with no room for a drawer column beside its views (a
       * phone), so every widget shows in a modal instead
       */
      modalWidgets: false,
    }))
    .views(self => ({
      /**
       * #getter
       * whether the drawer column is on screen: there is something to show, it
       * is not minimized to the FAB, and it is not currently a modal instead.
       *
       * A getter rather than each host's own `&&`, because the hosts drifted --
       * the app shell tested `poppedOut` and the embedded view did not, so the
       * day a popout button reaches the embedded drawer header it would render
       * the modal and the drawer at once.
       */
      get drawerVisible() {
        return (
          Boolean(self.visibleWidget) &&
          !self.minimized &&
          !self.poppedOut &&
          !self.modalWidgets
        )
      },
      /**
       * #getter
       * the visible widget's preferred width while it has one, else the saved
       * `drawerWidth`, which a wide mode therefore never overwrites
       */
      get effectiveDrawerWidth(): number {
        return self.visibleWidget?.preferredDrawerWidth ?? self.drawerWidth
      },
      /**
       * #getter
       * whether the visible widget shows in a modal: popped out of the drawer,
       * or on a host with no room for one
       */
      get modalWidgetVisible() {
        return (
          Boolean(self.visibleWidget) &&
          !self.minimized &&
          (self.poppedOut || self.modalWidgets)
        )
      },
    }))
    .actions(self => {
      function setEffectiveDrawerWidth(width: number) {
        const widget = self.visibleWidget
        if (
          widget?.preferredDrawerWidth !== undefined &&
          widget.setPreferredDrawerWidth
        ) {
          widget.setPreferredDrawerWidth(width)
        } else {
          self.drawerWidth = width
        }
      }
      return {
        /**
         * #action
         */
        setDrawerPosition(arg: DrawerPosition) {
          self.drawerPosition = arg
          localStorageSetItem('drawerPosition', arg)
        },

        /**
         * #action
         */
        updateDrawerWidth(
          drawerWidth: number,
          availableWidth: number = window.innerWidth,
        ) {
          const width = clampDrawerWidth(drawerWidth, availableWidth)
          setEffectiveDrawerWidth(width)
          return width
        },

        /**
         * #action
         */
        resizeDrawer(
          distance: number,
          availableWidth: number = window.innerWidth,
        ) {
          const signed = self.drawerPosition === 'left' ? -distance : distance
          const oldDrawerWidth = self.effectiveDrawerWidth
          const width = clampDrawerWidth(
            oldDrawerWidth - signed,
            availableWidth,
          )
          setEffectiveDrawerWidth(width)
          return oldDrawerWidth - width
        },

        /**
         * #action
         */
        addWidget(
          typeName: string,
          id: string,
          initialState = {},
          conf?: unknown,
        ) {
          self.widgets.set(id, {
            ...initialState,
            id,
            type: typeName,
            configuration: conf ?? { type: typeName },
          })
          return self.widgets.get(id)!
        },

        /**
         * #action
         */
        showWidget(widget: WidgetStateModel) {
          if (self.activeWidgets.has(widget.id)) {
            self.activeWidgets.delete(widget.id)
          }
          self.activeWidgets.set(widget.id, widget)
          self.minimized = false
        },

        /**
         * #action
         * closes the widget, and removes it from the session when its type sets
         * `discardOnClose`. Minimizing the drawer is not closing.
         */
        hideWidget(widget: WidgetStateModel) {
          self.activeWidgets.delete(widget.id)
          if (self.activeWidgets.size === 0) {
            self.poppedOut = false
          }
          if (
            self.widgets.get(widget.id) === widget &&
            pluginManager.getWidgetType(widget.type).discardOnClose
          ) {
            detach(widget)
            scheduleDetachedDestroy(widget)
          }
        },

        /**
         * #action
         * Put the widgets back as a session snapshot just applied has them.
         * The apply fills them before the views, so a reference into a view it
         * brings back empties, and it keeps the order of the widgets already
         * open, the last of which is the one showing.
         */
        restoreWidgets(snapshot: DrawerSnapshot) {
          const { widgets = {}, activeWidgets = {} } = snapshot
          applySnapshot(self.widgets, widgets)
          const open = Object.keys(activeWidgets)
          if (!sameItems(open, [...self.activeWidgets.keys()])) {
            self.activeWidgets.clear()
            applySnapshot(self.activeWidgets, activeWidgets)
          }
        },

        /**
         * #action
         */
        minimizeWidgetDrawer() {
          self.minimized = true
        },
        /**
         * #action
         */
        showWidgetDrawer() {
          self.minimized = false
        },
        /**
         * #action
         * show the visible widget in a modal dialog, freeing the drawer column
         */
        popoutWidget() {
          self.poppedOut = true
        },
        /**
         * #action
         */
        returnWidgetToDrawer() {
          self.poppedOut = false
        },
        /**
         * #action
         */
        setModalWidgets(flag: boolean) {
          self.modalWidgets = flag
        },
        /**
         * #action
         */
        hideAllWidgets() {
          for (const widget of [...self.activeWidgets.values()]) {
            this.hideWidget(widget)
          }
          self.poppedOut = false
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       * the modal's close button: a popped-out widget goes back to the drawer,
       * and with no drawer to go back to the widget closes
       */
      closeModalWidget() {
        const widget = self.visibleWidget
        if (self.modalWidgets && widget) {
          self.hideWidget(widget)
        } else {
          self.returnWidgetToDrawer()
        }
      },
      /**
       * #action
       * adds the widget, replacing one with the same id, and shows it
       */
      openWidget(
        typeName: string,
        id: string,
        initialState = {},
        conf?: unknown,
      ) {
        const widget = self.addWidget(typeName, id, initialState, conf)
        self.showWidget(widget)
        return widget
      },
    }))
    .actions(self => ({
      /**
       * #action
       * opens a configuration editor to configure the given thing,
       * and sets the current task to be configuring it
       * @param configuration - can be an MST model or a frozen/plain object with trackId
       */
      editConfiguration(
        configuration: AnyConfigurationModel | { trackId: string },
        opts?: { expandedDisplayId?: string },
      ) {
        const isNode = isConfigurationModel(configuration)
        if (!isNode && !('trackId' in configuration)) {
          throw new Error(
            'must pass a configuration model or frozen config with trackId to editConfiguration',
          )
        }
        const trackId: unknown = configuration.trackId
        const workingCopy =
          typeof trackId === 'string'
            ? getEditableTrackConfigById(self, trackId)
            : undefined
        const editor = self.openWidget(
          'ConfigurationEditorWidget',
          'configEditor',
        )
        if (!isConfigurationEditor(editor)) {
          throw new Error(
            `the registered ${editor.type} has no setTrackId or setTarget, so it cannot edit a configuration`,
          )
        }
        // A shown track edits its working copy, so the editor edits that same
        // node, and follows it when an undo replaces it (ADR-032). A node the
        // session does not resolve by id, such as a track a view holds
        // inline, is edited as it stands.
        if (
          typeof trackId === 'string' &&
          workingCopy &&
          (!isNode || workingCopy === configuration)
        ) {
          editor.setTrackId(trackId)
        } else {
          editor.setTarget(
            isNode
              ? configuration
              : pluginManager
                  .pluggableConfigSchemaType('track')
                  .create(configuration, getEnv(self)),
          )
        }
        editor.setExpandedDisplayId(opts?.expandedDisplayId)
      },
    }))
    .preProcessSnapshot(snap =>
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      snap ? withoutDrawerPosition(snap) : snap,
    )
    .postProcessSnapshot(snap => {
      // drawerPosition is a personal per-browser layout preference, not shared
      // view state: destructure it out so it never lands in the snapshot. It
      // stays localStorage-backed, so each browser keeps its own value.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!snap) {
        return snap
      }
      const { drawerPosition, ...rest } = snap
      return {
        ...rest,
      } as typeof snap
    })
}

/** Session mixin MST type for a session that manages drawer widgets */
export type SessionWithDrawerWidgetsType = ReturnType<
  typeof DrawerWidgetSessionMixin
>

/** Instance of a session that manages drawer widgets */
export type SessionWithDrawerWidgets = Instance<SessionWithDrawerWidgetsType>
