import { Typography } from '@mui/material'

import { isRowArrangementWidget } from './types.ts'

const RowsHelp = (
  <>
    <Typography gutterBottom>
      Each change redraws the track as you make it, and Ctrl+Z undoes it.
    </Typography>
    <Typography gutterBottom>
      Color by colors the rows by an attribute; click a value's swatch to change
      its color. A row's own swatch gives that row a color of its own, which
      holds under every choice until Automatic in its picker or Reset to
      defaults in the ⋮ menu.
    </Typography>
    <Typography gutterBottom>
      A checkbox shows or hides its row. A column header's ▾ sorts the rows by
      that column, and unticking a value there hides its rows. The row ⋮ shows
      it alone, moves it or renames it.
    </Typography>
  </>
)

const PlotHelp = (
  <Typography>The plot's colors above and below the origin.</Typography>
)

/** The drawer's ? text for what it shows: the rows, or a lone plot's colors. */
export default function rowArrangementHelp(widget: unknown) {
  const display = isRowArrangementWidget(widget)
    ? widget.liveDisplay()
    : undefined
  return display &&
    display.discoveredRows.length <= 1 &&
    display.rowArrangementPlotColor
    ? PlotHelp
    : RowsHelp
}
