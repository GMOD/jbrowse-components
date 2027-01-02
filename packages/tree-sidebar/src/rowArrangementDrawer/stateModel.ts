import { ElementId } from '@jbrowse/core/util/types/mst'
import {
  addDisposer,
  isAlive,
  tryReference,
  types,
} from '@jbrowse/mobx-state-tree'

import { isRowArrangementDisplay, showsRowTable } from './types.ts'

import type { RowArrangementDisplay } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { IAnyComplexType, Instance } from '@jbrowse/mobx-state-tree'

const HIDE_DEBOUNCE_MS = 300

interface HideDraft {
  value: readonly string[]
  base: string
}

// What pending hides were made against: the display, everything narrowing
// its rows, and its count of the Show alls and resets that rewrite them. A
// move in any voids them, an undo from the menu included.
function hiddenBase(display: RowArrangementDisplay | undefined) {
  return display
    ? JSON.stringify([
        display.id,
        display.rowNarrowingResets,
        display.rowHidden,
        display.rowFilter,
        display.rowFocus,
      ])
    : ''
}

// Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, wherever the layout puts the letter
function isHistoryKey(event: KeyboardEvent) {
  const key = event.key.toLowerCase()
  return (event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')
}

/**
 * #stateModel RowArrangementWidget
 * Drawer widget editing one row display's `rows` live: which rows show, their
 * order, labels and colors. The display is a safe reference, so hiding its
 * track empties the drawer rather than leaving it writing to a dead node.
 */
export function stateModelFactory(pluginManager: PluginManager) {
  return widgetModelOver(
    pluginManager.pluggableMstType('display', 'stateModel'),
  )
}

/** The widget over displays of `displayType`. */
export function widgetModelOver<T extends IAnyComplexType>(displayType: T) {
  return types
    .model('RowArrangementWidget', {
      /**
       * #property
       */
      id: ElementId,
      /**
       * #property
       */
      type: types.literal('RowArrangementWidget'),
      /**
       * #property
       */
      display: types.safeReference(displayType),
    })
    .volatile(() => ({
      hideDraft: undefined as HideDraft | undefined,
      hideTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    }))
    .views(self => ({
      /**
       * #method
       * The display, where it is alive and one the drawer edits; a method,
       * so a display dying mid-action is never answered from a cache.
       */
      liveDisplay() {
        const display = isAlive(self)
          ? tryReference(() => self.display)
          : undefined
        return isRowArrangementDisplay(display) && isAlive(display)
          ? display
          : undefined
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The `rows.hidden` the checkboxes show: the pending hides while the
       * display's own has not moved since they were made, else its own.
       */
      get hidden(): readonly string[] {
        const display = self.liveDisplay()
        const draft = self.hideDraft
        return draft?.base === hiddenBase(display)
          ? draft.value
          : (display?.rowHidden ?? [])
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get hiddenSet(): ReadonlySet<string> {
        return new Set(self.hidden)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Write the pending hides to `rows.hidden` once, where the display's
       * own has not moved since they were made.
       */
      flushHidden() {
        clearTimeout(self.hideTimer)
        self.hideTimer = undefined
        const display = self.liveDisplay()
        const draft = self.hideDraft
        if (display && draft) {
          if (draft.base === hiddenBase(display)) {
            display.setRowHidden(draft.value)
            self.hideDraft = {
              value: draft.value,
              base: hiddenBase(display),
            }
          } else {
            self.hideDraft = undefined
          }
        }
      },
      /**
       * #action
       * Drop the pending hides unwritten.
       */
      dropHidden() {
        clearTimeout(self.hideTimer)
        self.hideTimer = undefined
        self.hideDraft = undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Hide `names`, written to `rows.hidden` once the clicks pause: a hide
       * is a fetch input on the variant and MAF displays.
       */
      editHidden(names: readonly string[]) {
        self.hideDraft = {
          value: names,
          base: hiddenBase(self.liveDisplay()),
        }
        clearTimeout(self.hideTimer)
        self.hideTimer = setTimeout(() => {
          if (isAlive(self)) {
            self.flushHidden()
          }
        }, HIDE_DEBOUNCE_MS)
      },
      /**
       * #action
       * "Show all": the pending hides go, then the display's `showAllRows`.
       */
      showAll() {
        self.dropHidden()
        self.liveDisplay()?.showAllRows()
        self.liveDisplay()?.setScrollTop(0)
      },
      /**
       * #action
       * The row's "Show only this row", after the pending hides land.
       */
      showOnly(name: string) {
        self.flushHidden()
        self.liveDisplay()?.showOnlyRow(name)
      },
      // On the window's capture phase, ahead of the undo the document's
      // keydown makes, so a pending hide lands before it rather than after
      afterCreate() {
        const flushBeforeHistory = (event: KeyboardEvent) => {
          if (isHistoryKey(event) && isAlive(self)) {
            self.flushHidden()
          }
        }
        window.addEventListener('keydown', flushBeforeHistory, true)
        addDisposer(self, () => {
          window.removeEventListener('keydown', flushBeforeHistory, true)
        })
      },
      // Closing the drawer detaches the widget, after which its display no
      // longer resolves, so the pending hides land while it still does
      beforeDetach() {
        self.flushHidden()
      },
      beforeDestroy() {
        self.flushHidden()
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Show or hide one row, by name. A row hidden through the row it
       * answers to shows by that name giving way: to its other rows' own
       * where it names no row (a haplotype under its sample's name), and to
       * nothing where it does (a MAF copy row under its species'), so the
       * whole species shows.
       */
      toggleHidden(name: string) {
        const display = self.liveDisplay()
        const hidden = self.hidden
        const rows = display?.arrangedRows ?? []
        const parent = display?.rowAlias?.(name)
        const viaParent =
          parent !== undefined && parent !== name && hidden.includes(parent)
        const parentIsRow = rows.some(row => row.name === parent)
        const others = hidden.filter(n => n !== parent && n !== name)
        self.editHidden(
          viaParent
            ? parentIsRow
              ? others
              : [
                  ...others,
                  ...rows
                    .map(row => row.name)
                    .filter(
                      n =>
                        n !== name &&
                        !others.includes(n) &&
                        display?.rowAlias?.(n) === parent,
                    ),
                ]
            : hidden.includes(name)
              ? hidden.filter(n => n !== name)
              : [...hidden, name],
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * "Reset to defaults": the pending hides go, then every `rows` member
       * returns to the config's, pins and the Color by choice included, and
       * the plot color with them, which Color by clears. Where the drawer
       * shows the plot color alone, only that.
       */
      reset() {
        const display = self.liveDisplay()
        self.dropHidden()
        if (display && showsRowTable(display)) {
          display.resetRowDefaults()
        }
        display?.resetPlotColor?.()
      },
    }))
    .views(self => ({
      /**
       * #method
       * The drawer header ⋮ menu's own rows: "Reset to defaults" while the
       * rows, or a lone plot's color, differ from the config's, and "Edit
       * plot..." where the display has a plot dialog.
       */
      drawerMenuItems() {
        const display = self.liveDisplay()
        const custom =
          !!display &&
          (!!display.plotColorIsCustom ||
            (showsRowTable(display) &&
              (display.rowArrangementIsCustom ||
                display.rowNarrowingIsCustom ||
                display.rowColorChoiceIsCustom)))
        return [
          ...(custom
            ? [
                {
                  label: 'Reset to defaults',
                  onClick: () => {
                    self.reset()
                  },
                },
              ]
            : []),
          ...(display?.openPlotDialog
            ? [
                {
                  label: 'Edit plot...',
                  onClick: () => {
                    display.openPlotDialog?.()
                  },
                },
              ]
            : []),
        ]
      },
    }))
}

export interface RowArrangementWidgetModel extends Instance<
  ReturnType<typeof stateModelFactory>
> {}
