import { useLiveDraft } from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Link, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import PlotColorRow from '../rowArrangementDialog/PlotColorRow.tsx'
import RowColorSection from './RowColorSection.tsx'
import RowShowTable from './RowShowTable.tsx'
import { listedRows } from './rowShowing.ts'

import type { PlotColorControl } from '../rowArrangementDialog/RowArrangementDialog.tsx'
import type { RowArrangementWidgetModel } from './stateModel.ts'
import type { RowArrangementDisplay } from './types.ts'

const useStyles = makeStyles()(theme => ({
  root: {
    boxSizing: 'border-box',
    padding: theme.spacing(1.5),
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
  },
  narrowing: {
    alignSelf: 'flex-end',
  },
}))

const PlotColorLine = observer(function PlotColorLine({
  display,
  plotColor,
}: {
  display: RowArrangementDisplay
  plotColor: PlotColorControl
}) {
  const { above, below } = plotColor
  const { draft, edit } = useLiveDraft<{ above: string; below: string }>({
    node: display,
    held: () => {
      const live = display.rowArrangementPlotColor
      return `${live?.above} ${live?.below}`
    },
    write: plotColor.onSubmit,
  })
  return (
    <PlotColorRow
      above={draft?.above ?? above}
      below={draft?.below ?? below}
      cut={plotColor.cut}
      editable={plotColor.mode === 'edit'}
      reason={plotColor.reason}
      onChange={edit}
    />
  )
})

const NarrowingLine = observer(function NarrowingLine({
  model,
  display,
}: {
  model: RowArrangementWidgetModel
  display: RowArrangementDisplay
}) {
  const { classes } = useStyles()
  return listedRows(display).length < display.arrangedRows.length ? (
    <Typography
      variant="body2"
      color="textSecondary"
      className={classes.narrowing}
      data-testid="row-arrangement-shown"
    >
      Showing {display.shownRows.length} of {display.expandedRows.length}
      {' · '}
      <Link
        component="button"
        variant="body2"
        onClick={() => {
          model.showAll()
        }}
      >
        Show all
      </Link>
    </Typography>
  ) : null
})

const DrawerBody = observer(function DrawerBody({
  model,
  display,
  toolbarHeight,
}: {
  model: RowArrangementWidgetModel
  display: RowArrangementDisplay
  toolbarHeight: number
}) {
  const { classes } = useStyles()
  const plotColor = display.rowArrangementPlotColor
  return (
    <div
      className={classes.root}
      style={{ height: `calc(100% - ${toolbarHeight}px)` }}
    >
      {display.discoveredRows.length > 1 ? (
        <>
          <RowColorSection display={display} />
          <NarrowingLine model={model} display={display} />
          <RowShowTable model={model} display={display} />
        </>
      ) : plotColor ? (
        <PlotColorLine display={display} plotColor={plotColor} />
      ) : null}
    </div>
  )
})

export default observer(function RowArrangementWidget({
  model,
  toolbarHeight = 0,
}: {
  model: RowArrangementWidgetModel
  toolbarHeight?: number
}) {
  const display = model.liveDisplay()
  return display ? (
    <DrawerBody
      key={display.id}
      model={model}
      display={display}
      toolbarHeight={toolbarHeight}
    />
  ) : (
    <Typography color="text.secondary" style={{ padding: 16 }}>
      The track this edited is no longer shown.
    </Typography>
  )
})
