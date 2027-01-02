import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { toLocale } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Link, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { pickOutMenuItems } from './pickOutMenuItems.ts'

import type { PickOutModel } from './pickOutMenuItems.ts'

const useStyles = makeStyles()(theme => ({
  notes: {
    position: 'absolute',
    right: 4,
    // above the corner's refetch chip
    bottom: 22,
    pointerEvents: 'none',
    zIndex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
  },
  note: {
    padding: '0 4px',
    borderRadius: 2,
    background: theme.palette.background.paper,
    opacity: 0.85,
  },
  link: {
    pointerEvents: 'auto',
  },
  swatch: {
    display: 'inline-block',
    width: 9,
    height: 9,
    margin: '0 3px 0 6px',
  },
}))

// More ribbons than this per pixel of width and no one of them can be followed.
// hg38 over danRer11 has 71 at 1300 px. The densest of our figures, wheat's
// subgenomes at 27, still reads, its ribbons running side by side.
const TANGLED_PER_PX = 30

const MAX_NAMED = 6

interface RibbonNotesModel extends PickOutModel {
  width: number
  shortAlignments: { hidden: number; total: number }
  setDeclutter: (value: boolean) => void
  pickedOutChips: readonly { refName: string; color?: string }[]
}

type LinkProps = React.ComponentProps<'button'>

const NoteLink = observer(function NoteLink(props: LinkProps) {
  const { classes } = useStyles()
  return (
    <Link
      component="button"
      className={classes.link}
      variant="caption"
      {...props}
    />
  )
})

/**
 * What a ribbon view does to its alignments that the picture alone does not
 * say, in the corner with the way out of it: the chromosomes picked out, or an
 * offer to pick one where the ribbons are a tangle, and how many alignments are
 * hidden as too short to see. Nothing where none of that holds.
 */
const RibbonNotes = observer(function RibbonNotes({
  model,
}: {
  model: RibbonNotesModel
}) {
  const { classes } = useStyles()
  const { pickedOutChips: chips, width } = model
  const { hidden, total } = model.shortAlignments
  const rest = chips.length - MAX_NAMED
  const picking = chips.length > 0
  const pickable = pickOutMenuItems(model).length > 0
  const offersPick = pickable && total - hidden > TANGLED_PER_PX * width
  return picking || offersPick || hidden > 0 ? (
    <div className={classes.notes}>
      {/* one line before and after the first pick, or the menu it opens would
          close under the reader choosing a second */}
      {picking || offersPick ? (
        <Typography
          variant="caption"
          color="textSecondary"
          className={classes.note}
          data-testid="pick-out-note"
        >
          {picking ? (
            <>
              Picked out:
              {chips.slice(0, MAX_NAMED).map(({ refName, color }) => (
                <span key={refName}>
                  {color === undefined ? (
                    ' '
                  ) : (
                    <span
                      className={classes.swatch}
                      style={{ background: color }}
                    />
                  )}
                  {refName}
                </span>
              ))}
              {rest > 0 ? ` and ${rest} more` : ''}
            </>
          ) : (
            `${toLocale(total - hidden)} alignments`
          )}
          {pickable ? (
            <>
              {' · '}
              <CascadingMenuButton
                ButtonComponent={NoteLink}
                menuItems={() => pickOutMenuItems(model)}
              >
                {picking ? 'Pick more' : 'Pick out a chromosome'}
              </CascadingMenuButton>
            </>
          ) : null}
          {picking ? (
            <>
              {' · '}
              <NoteLink
                onClick={() => {
                  model.clearPickedOut()
                }}
              >
                Color all
              </NoteLink>
            </>
          ) : null}
        </Typography>
      ) : null}
      {hidden > 0 ? (
        <Typography
          variant="caption"
          color="textSecondary"
          className={classes.note}
          data-testid="short-alignments-note"
        >
          Showing {toLocale(total - hidden)} of {toLocale(total)} alignments
          {' · '}
          <NoteLink
            onClick={() => {
              model.setDeclutter(false)
            }}
          >
            Show all
          </NoteLink>
        </Typography>
      ) : null}
    </div>
  ) : null
})

export default RibbonNotes
