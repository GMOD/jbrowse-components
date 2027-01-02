import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { rowsConfigSchema } from '@jbrowse/display-kit/rowsConfigSchema'
import { detach, types } from '@jbrowse/mobx-state-tree'

import { TreeSidebarMixin } from '../TreeSidebarMixin.ts'
import { ROW_ARRANGEMENT_WIDGET_ID } from './constants.ts'
import { openRowArrangementDrawer } from './openRowArrangementDrawer.ts'
import { widgetModelOver } from './stateModel.ts'

const configSchema = ConfigurationSchema('DrawerTestDisplay', {
  rows: rowsConfigSchema,
})

const Display = types
  .compose(
    'DrawerTestDisplay',
    TreeSidebarMixin(),
    types.model({
      id: types.identifier,
      type: types.literal('DrawerTestDisplay'),
      configuration: configSchema,
    }),
  )
  .views(() => ({
    get discoveredRows() {
      return [
        { name: 'a', group: 'x' },
        { name: 'b', group: 'y' },
        { name: 'c', group: 'x' },
      ]
    },
  }))
  .actions(() => ({
    setScrollTop() {},
    clearHoveredFeature() {},
  }))

const Widget = widgetModelOver(Display)

// The root stands in for the session a reset reads its base through, which
// keeps none here
function setup() {
  const root = types
    .model({ display: Display, widget: Widget })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: { id: 'd', type: 'DrawerTestDisplay', configuration: {} },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  return { display: root.display, widget: root.widget }
}

function press(key: string) {
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }),
  )
}

test('a pending hide lands before an undo the keyboard makes', () => {
  const { display, widget } = setup()
  let hiddenAtUndo: readonly string[] | undefined
  const undo = (event: KeyboardEvent) => {
    if (event.key === 'z') {
      hiddenAtUndo = display.rowHidden
    }
  }
  document.addEventListener('keydown', undo)
  widget.toggleHidden('b')
  expect(display.rowHidden).toEqual([])
  press('z')
  document.removeEventListener('keydown', undo)
  expect(hiddenAtUndo).toEqual(['b'])
})

test('a Show all made elsewhere drops the pending hides', () => {
  jest.useFakeTimers()
  const { display, widget } = setup()
  widget.toggleHidden('b')
  expect(widget.hidden).toEqual(['b'])
  display.showAllRows()
  expect(widget.hidden).toEqual([])
  jest.runAllTimers()
  expect(display.rowHidden).toEqual([])
  jest.useRealTimers()
})

test('the drawer ⋮ offers Reset to defaults only while a row is custom, and it clears every pin', () => {
  const { display, widget } = setup()
  const labels = () => widget.drawerMenuItems().map(item => item.label)
  expect(labels()).toEqual([])
  display.setRowColorPins(new Map([['a', '#ff0000']]))
  expect(labels()).toEqual(['Reset to defaults'])
  widget.toggleHidden('b')
  widget.drawerMenuItems()[0]!.onClick()
  expect(display.rowColorPins.size).toBe(0)
  expect(widget.hidden).toEqual([])
  expect(labels()).toEqual([])
})

test("the drawer ⋮'s Reset to defaults returns Color by to the config's choice", () => {
  const { display, widget } = setup()
  display.setRowColorChoice('group')
  expect(widget.drawerMenuItems().map(item => item.label)).toEqual([
    'Reset to defaults',
  ])
  widget.drawerMenuItems()[0]!.onClick()
  expect(display.rowColorChoice).toBe('')
  expect(widget.drawerMenuItems()).toEqual([])
})

test("the ⋮'s Reset to defaults resets a lone plot's color, and touches no row", () => {
  const LonePlot = types
    .compose('LonePlot', Display, types.model({}))
    .volatile(() => ({ plotColorIsCustom: true }))
    .views(() => ({
      get discoveredRows() {
        return [{ name: 'a', group: 'x' }]
      },
      get rowArrangementPlotColor() {
        return {}
      },
    }))
    .actions(self => ({
      resetPlotColor() {
        self.plotColorIsCustom = false
      },
    }))
  const { display, widget } = types
    .model({ display: LonePlot, widget: widgetModelOver(LonePlot) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: { id: 'd', type: 'DrawerTestDisplay', configuration: {} },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  display.setRowLabels({ a: 'A' })
  widget.drawerMenuItems()[0]!.onClick()
  expect(display.plotColorIsCustom).toBe(false)
  expect(display.rowLabels).toEqual({ a: 'A' })
  expect(widget.drawerMenuItems()).toEqual([])
})

test("the ⋮'s Reset to defaults brings back the plot color Color by cleared", () => {
  const PlotWithRows = types
    .compose('PlotWithRows', Display, types.model({}))
    .volatile(() => ({ plotColorIsCustom: false }))
    .actions(self => ({
      resetPlotColor() {
        self.plotColorIsCustom = false
      },
      paintRowColors() {
        self.plotColorIsCustom = true
      },
    }))
    .views(self => ({
      get rowArrangementPlotColor() {
        return {}
      },
      get rowColorOverride() {
        return { paintRowColors: self.paintRowColors }
      },
    }))
  const { display, widget } = types
    .model({ display: PlotWithRows, widget: widgetModelOver(PlotWithRows) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: { id: 'd', type: 'DrawerTestDisplay', configuration: {} },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  display.colorRowsBy('group')
  expect(display.plotColorIsCustom).toBe(true)
  widget.drawerMenuItems()[0]!.onClick()
  expect(display.plotColorIsCustom).toBe(false)
  expect(display.rowColorChoice).toBe('')
  expect(widget.drawerMenuItems()).toEqual([])
})

// Haplotype rows, each answering to its sample's name, which no row bears
const HaplotypeDisplay = types
  .compose('HaplotypeDisplay', Display, types.model({}))
  .views(() => ({
    get discoveredRows() {
      return ['S1 HP1', 'S1 HP2', 'S1 HP3', 'S2 HP1'].map(name => ({
        name,
        group: 'x',
      }))
    },
    get rowAlias() {
      return (name: string) => name.split(' ')[0]
    },
  }))

test('a haplotype hidden by its own name and its sample shows on the first click', () => {
  const { widget, display } = types
    .model({
      display: HaplotypeDisplay,
      widget: widgetModelOver(HaplotypeDisplay),
    })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .create({
      display: {
        id: 'd',
        type: 'DrawerTestDisplay',
        configuration: { rows: { hidden: ['S1', 'S1 HP1', 'S1 HP2'] } },
      },
      widget: { id: 'w', type: 'RowArrangementWidget', display: 'd' },
    })
  widget.toggleHidden('S1 HP1')
  widget.flushHidden()
  expect(display.rowHidden).toEqual(['S1 HP2', 'S1 HP3'])
})

// Two tracks and the session's one drawer slot, re-targeted as `openWidget`
// does it: the map reconciles the same widget node onto the new display
function setupTwo() {
  const session = types
    .model({
      first: Display,
      second: Display,
      widgets: types.map(Widget),
    })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .actions(self => ({
      openWidget(
        type: 'RowArrangementWidget',
        id: string,
        initialState: { display: string },
      ) {
        self.widgets.set(id, { ...initialState, id, type })
        return self.widgets.get(id)!
      },
      showWidget() {},
    }))
    .create({
      first: { id: 'first', type: 'DrawerTestDisplay', configuration: {} },
      second: { id: 'second', type: 'DrawerTestDisplay', configuration: {} },
    })
  openRowArrangementDrawer(session.first)
  const widget = session.widgets.get(ROW_ARRANGEMENT_WIDGET_ID)!
  return { session, widget }
}

test('a pending hide lands on its own track when the drawer opens on another', () => {
  jest.useFakeTimers()
  const { session, widget } = setupTwo()
  widget.toggleHidden('b')
  openRowArrangementDrawer(session.second)
  jest.runAllTimers()
  expect(session.first.rowHidden).toEqual(['b'])
  expect(session.second.rowHidden).toEqual([])
  jest.useRealTimers()
})

test('a pending hide never lands on a track it was not made on', () => {
  jest.useFakeTimers()
  const { session, widget } = setupTwo()
  widget.toggleHidden('b')
  session.openWidget('RowArrangementWidget', ROW_ARRANGEMENT_WIDGET_ID, {
    display: 'second',
  })
  expect(widget.hidden).toEqual([])
  jest.runAllTimers()
  expect(session.second.rowHidden).toEqual([])
  jest.useRealTimers()
})

test('a pending hide lands when the drawer closes before the clicks pause', () => {
  const root = types
    .model({ display: Display, widgets: types.map(Widget) })
    .volatile(() => ({ rpcManager: {}, configuration: {} }))
    .actions(self => ({
      close() {
        detach(self.widgets.get('w')!)
      },
    }))
    .create({
      display: { id: 'd', type: 'DrawerTestDisplay', configuration: {} },
      widgets: { w: { id: 'w', type: 'RowArrangementWidget', display: 'd' } },
    })
  root.widgets.get('w')!.toggleHidden('b')
  root.close()
  expect(root.display.rowHidden).toEqual(['b'])
})

test('a filter written elsewhere voids the pending hides, so none lands on top of it', () => {
  const { display, widget } = setup()
  widget.toggleHidden('a')
  widget.toggleHidden('c')
  display.setRowFilter([{ field: 'group', noneOf: ['y'] }])
  widget.flushHidden()
  expect(display.rowHidden).toEqual([])
  expect(display.shownRows.map(row => row.name)).toEqual(['a', 'c'])
})
