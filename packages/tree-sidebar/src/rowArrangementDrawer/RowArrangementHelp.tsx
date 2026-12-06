import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { hasRowsMember } from './rowShowing.ts'
import { isRowArrangementWidget, showsRowTable } from './types.ts'

const RowsHelp = observer(function RowsHelp({
  hides,
  filters,
  labelOnly,
}: {
  hides: boolean
  filters: boolean
  labelOnly: boolean
}) {
  return (
    <>
      <Typography gutterBottom>
        Each change redraws the track as you make it, and Ctrl+Z undoes it.
      </Typography>
      <Typography gutterBottom>
        Color by colors the rows by an attribute; click a value's swatch to
        change its color. A row's own swatch gives that row a color of its own,
        which holds under every choice until Automatic in its picker or Reset to
        defaults in the ⋮ menu.
        {labelOnly
          ? ' A thin bar for a swatch colors only the bar beside the row label, and the plot keeps its own colors.'
          : null}
      </Typography>
      <Typography gutterBottom>
        {hides ? 'A checkbox shows or hides its row. ' : null}A column header's
        ▾ sorts the rows by that column
        {filters ? ', and unticking a value there hides its rows' : null}. The
        row ⋮ shows it alone, moves it or renames it.
      </Typography>
    </>
  )
})

const PlotHelp = (
  <Typography>The plot's colors above and below the origin.</Typography>
)

/** The drawer's ? text for what it shows: the rows, or a lone plot's colors. */
const RowArrangementHelp = observer(function RowArrangementHelp({
  widget,
}: {
  widget: unknown
}) {
  const display = isRowArrangementWidget(widget)
    ? widget.liveDisplay()
    : undefined
  return display && !showsRowTable(display) ? (
    PlotHelp
  ) : (
    <RowsHelp
      hides={!!display && hasRowsMember(display, 'hidden')}
      filters={!!display && hasRowsMember(display, 'filter')}
      labelOnly={!!display && !display.rowColorPaintsMarks}
    />
  )
})

export default RowArrangementHelp
