import { toLocale } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Link, Typography } from '@mui/material'
import { observer } from 'mobx-react'

const useStyles = makeStyles()(theme => ({
  note: {
    position: 'absolute',
    right: 4,
    // above the corner's refetch chip
    bottom: 22,
    pointerEvents: 'none',
    zIndex: 1,
    padding: '0 4px',
    borderRadius: 2,
    background: theme.palette.background.paper,
    opacity: 0.85,
  },
  link: {
    pointerEvents: 'auto',
  },
}))

/**
 * What a ribbon view leaves out as too short to see, in the corner of the
 * picture, with the way to draw it. Nothing while nothing is hidden.
 */
const ShortAlignmentsNote = observer(function ShortAlignmentsNote({
  model,
}: {
  model: {
    shortAlignments: { hidden: number; total: number }
    setDeclutter: (value: boolean) => void
  }
}) {
  const { classes } = useStyles()
  const { hidden, total } = model.shortAlignments
  return hidden > 0 ? (
    <Typography
      variant="caption"
      color="textSecondary"
      className={classes.note}
      data-testid="short-alignments-note"
    >
      Showing {toLocale(total - hidden)} of {toLocale(total)} alignments{' · '}
      <Link
        component="button"
        className={classes.link}
        variant="caption"
        onClick={() => {
          model.setDeclutter(false)
        }}
      >
        Show all
      </Link>
    </Typography>
  ) : null
})

export default ShortAlignmentsNote
