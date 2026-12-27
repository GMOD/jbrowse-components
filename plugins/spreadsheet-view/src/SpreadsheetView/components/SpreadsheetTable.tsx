import VirtualTable from '@jbrowse/core/ui/VirtualTable'
import { toLocale } from '@jbrowse/core/util'
import { highlightPatterns } from '@jbrowse/core/util/searchText'
import { cellText } from '@jbrowse/core/util/tableText'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import LocationCell from './LocationCell.tsx'
import MateCell from './MateCell.tsx'
import SpreadsheetToolbar from './SpreadsheetToolbar.tsx'

import type {
  GridRow,
  SheetColumn,
  SpreadsheetModel,
} from '../SpreadsheetModel.tsx'
import type { VirtualTableColumn } from '@jbrowse/core/ui/VirtualTable'

const useStyles = makeStyles()({
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  },
  table: {
    flex: 1,
    minHeight: 0,
    outline: 'none',
  },
})

// grouped only where the number is spelled as the file spells it, which an
// identifier such as 0012 or 2310009E13 is not
function numberText(value: unknown) {
  const text = cellText(value)
  const number = Number(text)
  return `${number}` === text ? toLocale(number) : text
}

function tableColumn(model: SpreadsheetModel, col: SheetColumn, fill: boolean) {
  const text = (row: GridRow) => cellText(col.value(row))
  return {
    id: col.field,
    header: col.header,
    fill,
    align: col.kind === 'number' ? 'right' : undefined,
    sortValue: col.value,
    title: text,
    cell:
      col.kind === 'location'
        ? row => <LocationCell model={model} row={row} />
        : col.kind === 'mate'
          ? row => <MateCell model={model} row={row} />
          : col.kind === 'number'
            ? row => numberText(col.value(row))
            : text,
  } satisfies VirtualTableColumn<GridRow>
}

const SpreadsheetTable = observer(function SpreadsheetTable({
  model,
}: {
  model: SpreadsheetModel
}) {
  const { classes } = useStyles()
  const {
    rows,
    shownColumns,
    sortedRows,
    sortColumn,
    sortAscending,
    filterText,
    effectiveSvTypeFilter,
    effectiveSvEventFilter,
  } = model
  const sortField = sortColumn?.field ?? ''
  return rows ? (
    <div className={classes.root}>
      <SpreadsheetToolbar model={model} />
      <div
        className={classes.table}
        tabIndex={-1}
        onKeyDown={event => {
          const delta =
            event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
          const modified =
            event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
          // the row menu is a portal, whose keys reach here through React
          if (
            delta &&
            !modified &&
            event.currentTarget.contains(event.target as Node)
          ) {
            event.preventDefault()
            // off the row, which unmounts once it scrolls out of view
            event.currentTarget.focus({ preventScroll: true })
            model.stepRow(delta)
          }
        }}
      >
        <VirtualTable
          testId="spreadsheet-view-data-grid"
          rows={sortedRows}
          columns={shownColumns.map((col, i) =>
            tableColumn(model, col, i === shownColumns.length - 1),
          )}
          widths={() =>
            Object.fromEntries(shownColumns.map(col => [col.field, col.width]))
          }
          sortField={sortField}
          sortAscending={sortAscending}
          onSort={(field, ascending) => {
            model.setSort(field, ascending)
          }}
          resetKey={JSON.stringify([
            filterText,
            effectiveSvTypeFilter,
            effectiveSvEventFilter,
          ])}
          scrollToRowId={model.selectedRowId}
          isRowSelected={row => row.id === model.selectedRowId}
          onRowClick={row => {
            // a drag that selects a cell's text ends in a click too
            if (!window.getSelection()?.toString()) {
              model.openRow(row)
            }
          }}
          highlightPatterns={highlightPatterns(filterText ?? '')}
          emptyMessage={
            rows.length ? 'No rows match the search and filters' : 'No rows'
          }
        />
      </div>
    </div>
  ) : null
})

export default SpreadsheetTable
