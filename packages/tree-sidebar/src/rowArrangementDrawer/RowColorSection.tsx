import { useId } from 'react'

import PopoverPicker from '@jbrowse/core/ui/PopoverPicker'
import { capitalizeFirst } from '@jbrowse/core/util'
import { NO_VALUE_LABEL } from '@jbrowse/core/util/categoricalField'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { pairedColorsOf } from '@jbrowse/display-kit/colorConfigSchema'
import { MenuItem, TextField, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { withPair, withoutPair } from '../color/rowColorChoice.ts'
import { firstSeenValues, swatchShape, uncoloredSwatch } from './rowShowing.ts'

import type { RowArrangementDisplay } from './types.ts'

const useStyles = makeStyles()(theme => ({
  choice: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
  },
  values: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: theme.spacing(1.5),
    rowGap: theme.spacing(0.5),
    flexShrink: 0,
    maxHeight: 96,
    overflowY: 'auto',
  },
  value: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
  },
}))

// Each value of `field` and the color its rows draw in
function fieldValues(display: RowArrangementDisplay, field: string) {
  const dealt = display.dealtValueColors
  const pairs = pairedColorsOf(display.rowColorChannel.scale)
  return firstSeenValues(display.expandedRows, field).map(value => ({
    value,
    color: dealt.get(value) ?? uncoloredSwatch(display),
    paired: pairs.has(value),
  }))
}

const ValueLine = observer(function ValueLine({
  display,
  field,
}: {
  display: RowArrangementDisplay
  field: string
}) {
  const { classes } = useStyles()
  return (
    <div className={classes.values} data-testid="row-color-values">
      {fieldValues(display, field).map(({ value, color, paired }) => {
        const label = value || NO_VALUE_LABEL
        return (
          <span key={value} className={classes.value}>
            <PopoverPicker
              label={`Color of ${label}`}
              color={color ?? 'auto'}
              unset={!paired}
              shape={swatchShape(display)}
              tooltip=""
              onChange={next => {
                display.setRowColorChannel(
                  withPair(display.rowColorChannel, value, next),
                )
              }}
              onUnset={() => {
                display.setRowColorChannel(
                  withoutPair(display.rowColorChannel, value),
                )
              }}
            />
            <Typography variant="body2">{label}</Typography>
          </span>
        )
      })}
    </div>
  )
})

/**
 * What colors the rows, live: None, an attribute, whose values follow on one
 * line with their colors, or each row its own palette color where a panel
 * shares the rows.
 */
const RowColorSection = observer(function RowColorSection({
  display,
}: {
  display: RowArrangementDisplay
}) {
  const { classes } = useStyles()
  const choice = display.rowColorChoice
  const byField = choice !== '' && choice !== 'name' ? choice : undefined
  const offersEachRow = display.sharesPanel || choice === 'name'
  const labelId = useId()
  const offersNothing =
    choice === '' &&
    !offersEachRow &&
    display.rowColorFieldsOffered.length === 0
  return offersNothing ? null : (
    <>
      <div className={classes.choice}>
        <Typography variant="body2" id={labelId}>
          Color by
        </Typography>
        <TextField
          select
          size="small"
          variant="outlined"
          value={choice}
          sx={{ minWidth: 160 }}
          slotProps={{
            select: { displayEmpty: true, labelId },
          }}
          onChange={event => {
            display.colorRowsBy(event.target.value)
          }}
        >
          <MenuItem value="">None</MenuItem>
          {display.rowColorFieldsOffered.map(field => (
            <MenuItem key={field} value={field}>
              {capitalizeFirst(field)}
            </MenuItem>
          ))}
          {offersEachRow ? (
            <MenuItem value="name">{display.rowNoun}</MenuItem>
          ) : null}
        </TextField>
      </div>
      {byField ? <ValueLine display={display} field={byField} /> : null}
    </>
  )
})

export default RowColorSection
