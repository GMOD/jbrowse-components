import { useRef, useState } from 'react'

import { CascadingMenuButton, SanitizedHTML } from '@jbrowse/core/ui'
import { ColorPopover } from '@jbrowse/core/ui/ColorPicker'
import PopoverPicker from '@jbrowse/core/ui/PopoverPicker'
import VirtualTable, {
  CellTextInput,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  columnFloor,
  fitColumnWidths,
} from '@jbrowse/core/ui/VirtualTable'
import {
  capitalizeFirst,
  getSession,
  getStr,
  measureGridWidth,
} from '@jbrowse/core/util'
import { NO_VALUE_LABEL } from '@jbrowse/core/util/categoricalField'
import { testsSomething } from '@jbrowse/core/util/fieldPredicate'
import { useLiveDraft } from '@jbrowse/core/util/hooks'
import { buildSearchText, searchMatcher } from '@jbrowse/core/util/searchText'
import { compareValues } from '@jbrowse/core/util/tableText'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import useMeasure from '@jbrowse/core/util/useMeasure'
import { ROW_IDENTITY_FIELDS } from '@jbrowse/display-kit/rowPredicateConfigSchema'
import { getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import FilterAltIcon from '@mui/icons-material/FilterAlt'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { Checkbox, TextField, Tooltip } from '@mui/material'
import { computed } from 'mobx'
import { observer } from 'mobx-react'

import { orderOver } from '../TreeSidebarMixin.ts'
import { arrangeRows } from '../rows/arrangeRows.ts'
import { isHiddenRow, rowFilterText } from '../rows/narrowRows.ts'
import {
  IDENTITY_FIELDS,
  extraColumns,
  rowFieldValue,
} from '../rows/rowFields.ts'
import {
  drawnUnder,
  firstSeenValues,
  hiddenValues,
  listedRows,
  namesHoldingAll,
  predicateSnapshot,
  showsSwatches,
  swatchShape,
  toggledValue,
  uncoloredSwatch,
  valueShows,
} from './rowShowing.ts'

import type { RowsMembers } from '../rows/baseRows.ts'
import type { Row } from '../types.ts'
import type { RowArrangementDisplay, RowShowingModel } from './types.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type {
  VirtualTableColumn,
  VirtualTableLeading,
} from '@jbrowse/core/ui/VirtualTable'
import type { IComputedValue } from 'mobx'

const SWATCH_WIDTH = 32
const MIN_TABLE_HEIGHT = 120

const useStyles = makeStyles()(theme => ({
  table: {
    flex: '0 1 auto',
    '& tbody tr:has(td:first-of-type input[type="checkbox"]:not(:checked)) td:not(:first-of-type)':
      { opacity: 0.55 },
  },
  cell: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  checkbox: {
    padding: 0,
    '& svg': { width: '1.15rem', height: '1.15rem' },
  },
  kebab: {
    padding: 0,
  },
  nameCell: {
    display: 'flex',
    alignItems: 'center',
  },
  nameText: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  menuAnchor: {
    display: 'inline-flex',
    color: theme.palette.text.secondary,
  },
  swatchCell: {
    display: 'flex',
    alignItems: 'center',
  },
  headerButton: {
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    padding: 0,
    border: 0,
    background: 'none',
    font: 'inherit',
    color: 'inherit',
    cursor: 'pointer',
  },
  headerLabel: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  arrow: {
    flexShrink: 0,
    fontSize: 18,
  },
  filterBox: {
    flexShrink: 0,
  },
  filtered: {
    flexShrink: 0,
    fontSize: 14,
    color: theme.palette.accent,
  },
}))

interface TableRow {
  id: string
  row: Row
}

function fieldText(row: Row, field: string) {
  return getStr(Reflect.get(row, field) ?? '')
}

function reorder(display: RowArrangementDisplay, next: readonly Row[]) {
  const { sort, tree } = getSnapshot<RowsMembers>(display.configuration.rows)
  const before = { sort, tree }
  const dropsTree = display.orderDropsRowTree(orderOver(display.rowSort, next))
  display.setRowOrder(next)
  if (dropsTree) {
    getSession(display).notify(
      'The new row order dropped the cluster tree',
      'info',
      {
        name: 'Undo',
        onClick: () => {
          if (isAlive(display)) {
            display.restoreRowOrder(before)
          }
        },
      },
    )
  }
}

// What `row` shows with no `rows.labels` entry of its own: its parent's entry,
// else the label its file gave it, else its name
function labelWithoutOwn(
  display: RowArrangementDisplay,
  name: string,
  labels: Readonly<Record<string, string>>,
) {
  const source = display.expandedRows.filter(row => row.name === name)
  const [row] = arrangeRows(source, { domain: [], labels }, display)
  return row?.label ?? name
}

// A row's own rows, such as a species' copies, move with it
function moved(
  { rowAlias }: RowArrangementDisplay,
  rows: readonly Row[],
  name: string,
  to: 'top' | 'bottom',
) {
  const moves = (r: Row) => r.name === name || rowAlias?.(r.name) === name
  const block = rows.filter(moves)
  const rest = rows.filter(r => !moves(r))
  return to === 'top' ? [...block, ...rest] : [...rest, ...block]
}

function sortedBy(rows: readonly Row[], value: (row: Row) => string) {
  return rows.toSorted((a, b) => compareValues(value(a), value(b), 1))
}

// The header menu's value rows: each ticked while its rows show, one the
// track's own rows.filter drops shown unticked and fixed, and one holding
// every shown row fixed ticked, so no untick empties the track
function valueMenuItems(
  model: RowShowingModel,
  display: RowArrangementDisplay,
  field: string,
): MenuItem[] {
  const filter = display.rowFilter
  const hides = hiddenValues(filter, field)
  const configText = rowFilterText(filter.filter(p => p.field === field))
  const shown = drawnUnder(display, model.hidden)
  const shownByValue = Map.groupBy(shown, row => rowFieldValue(row, field))
  return firstSeenValues(display.expandedRows, field).map((value): MenuItem => {
    const shows = valueShows(filter, field, value)
    const holdsEveryShownRow =
      shows && shownByValue.get(value)?.length === shown.length
    return {
      type: 'checkbox',
      label: value || NO_VALUE_LABEL,
      checked: shows,
      disabled: holdsEveryShownRow || (!shows && !hides.includes(value)),
      disabledHelpText: holdsEveryShownRow
        ? 'Every shown row has this value'
        : `The track's rows.filter keeps rows where ${configText}`,
      onClick: () => {
        model.flushHidden()
        display.setRowFilter(
          toggledValue(display.rowFilter, field, value).map(predicateSnapshot),
        )
      },
    }
  })
}

const HeaderMenuTrigger = observer(function HeaderMenuTrigger({
  children,
  ...props
}: {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  children?: React.ReactNode
  className?: string
  'aria-label'?: string
  'aria-haspopup'?: 'menu'
  'aria-expanded'?: boolean
}) {
  return (
    <button type="button" {...props}>
      {children}
    </button>
  )
})

const HeaderMenu = observer(function HeaderMenu({
  label,
  filtered,
  menuItems,
}: {
  label: string
  filtered: boolean
  menuItems: () => MenuItem[]
}) {
  const { classes } = useStyles()
  return (
    <CascadingMenuButton
      ButtonComponent={HeaderMenuTrigger}
      className={classes.headerButton}
      aria-label={`${label} menu`}
      menuItems={menuItems}
    >
      <span data-clip className={classes.headerLabel}>
        {label}
      </span>
      <ArrowDropDownIcon className={classes.arrow} />
      {filtered ? (
        <FilterAltIcon
          className={classes.filtered}
          titleAccess="Filtered"
          data-testid={`filtered-${label}`}
        />
      ) : null}
    </CascadingMenuButton>
  )
})

// Reads the pending hides itself, so a click redraws the checkboxes and
// nothing else in the table
const RowShowBox = observer(function RowShowBox({
  model,
  lastNames,
  name,
}: {
  model: RowShowingModel
  lastNames: IComputedValue<ReadonlySet<string>>
  name: string
}) {
  const { classes } = useStyles()
  const hidden = isHiddenRow(
    name,
    model.hiddenSet,
    model.liveDisplay()?.rowAlias,
  )
  const last = !hidden && lastNames.get().has(name)
  const box = (
    <Checkbox
      size="small"
      className={classes.checkbox}
      checked={!hidden}
      disabled={last}
      onChange={() => {
        model.toggleHidden(name)
      }}
      slotProps={{ input: { 'aria-label': `Show ${name}` } }}
    />
  )
  return last ? (
    <Tooltip title="The last shown row">
      <span>{box}</span>
    </Tooltip>
  ) : (
    box
  )
})

const HeaderShowBox = observer(function HeaderShowBox({
  model,
}: {
  model: RowShowingModel
}) {
  const { classes } = useStyles()
  const none = model.hidden.length === 0
  return (
    <Checkbox
      size="small"
      className={classes.checkbox}
      checked={none}
      indeterminate={!none}
      onChange={() => {
        model.editHidden([])
        model.flushHidden()
      }}
      slotProps={{
        input: { 'aria-label': 'Show all rows' },
      }}
    />
  )
})

const NameCell = observer(function NameCell({
  model,
  display,
  row,
  rows,
  color,
  offersSetColor,
  setColor,
}: {
  model: RowShowingModel
  display: RowArrangementDisplay
  row: Row
  rows: readonly Row[]
  color: string | undefined
  offersSetColor: boolean
  setColor: (color: string) => void
}) {
  const { classes } = useStyles()
  const [editing, setEditing] = useState(false)
  const cellRef = useRef<HTMLDivElement>(null)
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const label = row.label ?? row.name
  return editing ? (
    <CellTextInput
      value={label}
      label={`Rename ${row.name}`}
      allowBlank
      onCommit={text => {
        const { [row.name]: _old, ...rest } = display.rowLabels
        display.setRowLabels(
          text === '' || text === labelWithoutOwn(display, row.name, rest)
            ? rest
            : { ...rest, [row.name]: text },
        )
      }}
      onClose={() => {
        setEditing(false)
      }}
    />
  ) : (
    <div className={classes.nameCell} ref={cellRef}>
      <span className={classes.nameText}>{label}</span>
      <span className={classes.menuAnchor}>
        <CascadingMenuButton
          className={classes.kebab}
          size="small"
          aria-label={`${row.name} menu`}
          menuItems={() => [
            {
              label: 'Show only this row',
              disabled: !display.drawsRow(row),
              disabledHelpText: 'The track is set not to draw this row',
              onClick: () => {
                model.showOnly(row.name)
              },
            },
            {
              label: 'Move to top',
              onClick: () => {
                reorder(display, moved(display, rows, row.name, 'top'))
              },
            },
            {
              label: 'Move to bottom',
              onClick: () => {
                reorder(display, moved(display, rows, row.name, 'bottom'))
              },
            },
            {
              label: 'Rename',
              onClick: () => {
                setEditing(true)
              },
            },
            ...(offersSetColor
              ? [
                  {
                    label: 'Set color...',
                    onClick: () => {
                      setPickerAnchor(cellRef.current)
                    },
                  },
                ]
              : []),
          ]}
        >
          <MoreVertIcon fontSize="small" />
        </CascadingMenuButton>
      </span>
      <ColorPopover
        anchorEl={pickerAnchor}
        color={color ?? 'blue'}
        onChange={setColor}
        onClose={() => {
          setPickerAnchor(null)
        }}
      />
    </div>
  )
})

/**
 * The rows `rows.kept` and `rows.filter` leave, each with a checkbox meaning
 * shown, the swatch of the color it draws in, which picks its own, its name,
 * attributes and a menu. Each header's ▾ menu sorts the rows by its column
 * once, and an attribute's lists the values to filter by, but on a field
 * `rows.filter` refuses. A table taller than its room gets a filter box
 * narrowing the rows it lists by any text they show, which hides nothing in
 * the track.
 */
const RowShowTable = observer(function RowShowTable({
  model,
  display,
}: {
  model: RowShowingModel
  display: RowArrangementDisplay
}) {
  const { classes } = useStyles()
  const [wrappers] = useState(() => new WeakMap<Row, TableRow>())
  const [lastNames] = useState(() =>
    computed(() => {
      const live = model.liveDisplay()
      return live ? namesHoldingAll(live, model.hidden) : new Set<string>()
    }),
  )
  const [query, setQuery] = useState('')
  const all = display.arrangedRows
  const rows = listedRows(display)
  const contentHeight =
    HEADER_HEIGHT + Math.max(rows.length, 1) * ROW_HEIGHT + 2
  const [tableRef, { height }] = useMeasure('height')
  const overflows = height !== undefined && height < contentHeight - 1

  const pins = useLiveDraft<ReadonlyMap<string, string>>({
    node: display,
    held: () => JSON.stringify([...display.rowColorPins]),
    write: next => {
      display.setRowColorPins(next)
    },
  })
  const pinned = pins.draft ?? display.rowColorPins
  const swatches = showsSwatches(display, pinned)
  const setPin = (name: string, color: string) => {
    pins.edit(new Map([...pinned, [name, color]]))
  }

  const reserved = new Set<string>([
    ...IDENTITY_FIELDS,
    'label',
    'color',
    'rowColor',
    ...display.internalRowFields,
  ])
  const extras = extraColumns(all, reserved)
  const filtered = (field: string) =>
    display.rowFilter.some(p => p.field === field && testsSomething(p))

  const swatchColumn: VirtualTableColumn<TableRow> = {
    id: 'swatch',
    header: '',
    cell: ({ row }) => {
      const label = row.label ?? row.name
      const pin = pinned.get(row.name)
      return (
        <div className={classes.swatchCell}>
          <PopoverPicker
            label={`Color of ${row.name}`}
            color={pin ?? row.rowColor ?? uncoloredSwatch(display) ?? 'auto'}
            shape={swatchShape(display)}
            unset={pin === undefined}
            tooltip={pin === undefined ? '' : `${label}: hand-picked color`}
            onChange={next => {
              setPin(row.name, next)
            }}
            onUnset={() => {
              const next = new Map(pinned)
              next.delete(row.name)
              pins.edit(next)
              pins.flush()
            }}
          />
        </div>
      )
    },
  }

  const columns: VirtualTableColumn<TableRow>[] = [
    ...(swatches ? [swatchColumn] : []),
    {
      id: 'name',
      header: 'Name',
      headerControl: (
        <HeaderMenu
          label="Name"
          filtered={false}
          menuItems={() => [
            {
              label: 'Sort by name',
              onClick: () => {
                reorder(
                  display,
                  sortedBy(display.arrangedRows, r => r.label ?? r.name),
                )
              },
            },
          ]}
        />
      ),
      title: ({ row }) => row.name,
      cell: ({ row }) => (
        <NameCell
          model={model}
          display={display}
          row={row}
          rows={all}
          color={pinned.get(row.name) ?? row.rowColor}
          offersSetColor={!swatches}
          setColor={color => {
            setPin(row.name, color)
          }}
        />
      ),
    },
    ...extras.map((field): VirtualTableColumn<TableRow> => ({
      id: field,
      header: capitalizeFirst(field),
      headerControl: (
        <HeaderMenu
          label={capitalizeFirst(field)}
          filtered={filtered(field)}
          menuItems={() => [
            {
              label: `Sort by ${field}`,
              onClick: () => {
                reorder(
                  display,
                  sortedBy(display.arrangedRows, r => fieldText(r, field)),
                )
              },
            },
            ...(ROW_IDENTITY_FIELDS.includes(field)
              ? []
              : [
                  { type: 'divider' as const },
                  ...valueMenuItems(model, display, field),
                ]),
          ]}
        />
      ),
      cell: ({ row }) => (
        <div className={classes.cell}>
          <SanitizedHTML html={fieldText(row, field)} />
        </div>
      ),
    })),
  ]

  const measured: Record<string, number> = {
    ...(swatches ? { swatch: SWATCH_WIDTH } : {}),
    name: measureGridWidth(all.map(r => r.label ?? r.name)) + 40,
    ...Object.fromEntries(
      extras.map(field => [
        field,
        measureGridWidth([field, ...all.map(r => fieldText(r, field))]) + 20,
      ]),
    ),
  }

  const leading: VirtualTableLeading<TableRow> = {
    width: 28,
    header: () => <HeaderShowBox model={model} />,
    cell: ({ row }) => (
      <RowShowBox model={model} lastNames={lastNames} name={row.name} />
    ),
  }

  const matches = overflows ? searchMatcher(query) : undefined
  const tableRows = (
    matches
      ? rows.filter(row =>
          matches(
            buildSearchText([
              row.label,
              row.name,
              ...extras.map(field => fieldText(row, field)),
            ]),
          ),
        )
      : rows
  ).map(row => {
    const known = wrappers.get(row)
    const wrapper = known ?? { id: row.name, row }
    if (!known) {
      wrappers.set(row, wrapper)
    }
    return wrapper
  })

  return (
    <>
      {overflows ? (
        <TextField
          size="small"
          placeholder="Filter rows"
          value={query}
          className={classes.filterBox}
          slotProps={{ htmlInput: { 'aria-label': 'Filter rows' } }}
          onChange={event => {
            setQuery(event.target.value)
          }}
        />
      ) : null}
      <div
        ref={tableRef}
        className={classes.table}
        style={{
          height: contentHeight,
          minHeight: Math.min(contentHeight, MIN_TABLE_HEIGHT),
        }}
      >
        <VirtualTable
          rows={tableRows}
          columns={columns}
          leading={leading}
          widths={available =>
            fitColumnWidths(measured, available, id =>
              id === 'swatch'
                ? SWATCH_WIDTH
                : columnFloor(id, available - (swatches ? SWATCH_WIDTH : 0)),
            )
          }
          emptyMessage="No rows"
          testId="row-arrangement-drawer-rows"
        />
      </div>
    </>
  )
})

export default RowShowTable
