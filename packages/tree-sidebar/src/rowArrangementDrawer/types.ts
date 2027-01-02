import { ROW_ARRANGEMENT_WIDGET } from './constants.ts'

import type { ClusterRun } from '../TreeSidebarMixin.ts'
import type { RowColorSetting } from '../color/rowColors.ts'
import type { RowAlias, RowParent } from '../rows/arrangeRows.ts'
import type { RowNarrowing } from '../rows/narrowRows.ts'
import type { Row } from '../types.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Widget } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export interface PlotColorControl {
  above: string
  below: string
  /** Where the plot's color parts. */
  cut: number
  // `read` shows the pair beside `reason` and offers no edit, for a picture two
  // colors cannot say.
  mode: 'edit' | 'read'
  reason?: string
  onSubmit: (next: { above: string; below: string }) => void
}

/** The slice of a `TreeSidebarMixin` display the drawer reads and writes. */
export interface RowArrangementDisplay extends IStateTreeNode {
  id: string
  configuration: { rows: AnyConfigurationModel }
  discoveredRows: readonly Row[]
  expandedRows: readonly Row[]
  arrangedRows: Row[]
  shownRows: readonly Row[]
  rowFocus: readonly string[] | undefined
  rowHidden: readonly string[]
  rowNarrowingResets: number
  rowFilter: readonly FieldPredicate[]
  rowAlias: RowAlias | undefined
  rowParent: (row: Row) => RowParent | undefined
  rowNarrowing: RowNarrowing
  narrowRows: (rows: Row[], narrowing?: RowNarrowing) => Row[]
  drawsRow: (row: { name: string }) => boolean
  rowLabels: Readonly<Record<string, string>>
  rowSort: string[]
  rowColorChoice: string
  rowColorFields: readonly string[]
  rowColorFieldsOffered: readonly string[]
  rowColorPins: ReadonlyMap<string, string>
  rowPaletteDeals: boolean
  rowColorPaintsMarks: boolean
  sharesPanel: boolean
  rowNoun: string
  /** The color a row no row color reaches draws in, where the display says. */
  uncoloredRowColor?: string
  dealtValueColors: ReadonlyMap<string, string>
  rowColorChannel: RowColorSetting
  internalRowFields: readonly string[]
  rowArrangementIsCustom: boolean
  rowNarrowingShows: boolean
  rowNarrowingIsCustom: boolean
  rowColorFor: (choice: string) => RowColorSetting
  orderDropsRowTree: (order: readonly string[]) => boolean
  setRowOrder: (rows: readonly { name: string }[], run?: ClusterRun) => void
  setRowLabels: (labels: Readonly<Record<string, string>>) => void
  setRowHidden: (names: readonly string[]) => void
  setRowFilter: (filter: readonly unknown[]) => void
  showAllRows: () => void
  showOnlyRow: (name: string) => void
  restoreRowOrder: (order: { sort: unknown; tree: unknown }) => void
  setRowColorChoice: (choice: string) => void
  colorRowsBy: (choice: string) => void
  setRowColorChannel: (setting: RowColorSetting) => void
  setRowColorPins: (pins: ReadonlyMap<string, string>) => void
  resetRowArrangement: () => void
  resetRowDefaults: () => void
  rowColorChoiceIsCustom: boolean
  setScrollTop: (scrollTop: number) => void
  rowArrangementPlotColor?: PlotColorControl
  plotColorIsCustom?: boolean
  resetPlotColor?: () => void
  openPlotDialog?: () => void
}

export function isRowArrangementDisplay(
  thing: unknown,
): thing is RowArrangementDisplay {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'showOnlyRow' in thing &&
    'arrangedRows' in thing
  )
}

/** The drawer widget, where `thing` is it. */
export function isRowArrangementWidget(
  thing: unknown,
): thing is Widget & RowShowingModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'type' in thing &&
    thing.type === ROW_ARRANGEMENT_WIDGET &&
    'flushHidden' in thing
  )
}

/** The slice of the drawer widget the row table reads and writes. */
export interface RowShowingModel {
  hidden: readonly string[]
  hiddenSet: ReadonlySet<string>
  liveDisplay: () => RowArrangementDisplay | undefined
  toggleHidden: (name: string) => void
  editHidden: (names: readonly string[]) => void
  flushHidden: () => void
  showOnly: (name: string) => void
}

/**
 * Whether the drawer lists rows, which it does unless one row or none has a
 * plot color to show in their place.
 */
export function showsRowTable(
  display: Pick<
    RowArrangementDisplay,
    'discoveredRows' | 'rowArrangementPlotColor'
  >,
) {
  return display.discoveredRows.length > 1 || !display.rowArrangementPlotColor
}
