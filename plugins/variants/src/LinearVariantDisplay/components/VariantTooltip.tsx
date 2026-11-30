import BaseTooltip from '@jbrowse/core/ui/BaseTooltip'
import SanitizedHTML from '@jbrowse/core/ui/SanitizedHTML'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { getTooltipRows, tooltipHeading } from './getTooltipRows.ts'

import type { TooltipSource } from './getTooltipRows.ts'

const useStyles = makeStyles()({
  table: {
    borderCollapse: 'collapse',
  },
  keyCell: {
    whiteSpace: 'nowrap',
    paddingRight: 8,
    fontWeight: 'bold',
    verticalAlign: 'top',
  },
  // `anywhere`, not `break-word`: only `anywhere` lowers a table cell's
  // min-content width, so a comma-joined ID list with no spaces still wraps
  // inside BaseTooltip's 300px instead of widening the table past it
  valueCell: {
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
  },
  value: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 3,
    overflow: 'hidden',
  },
  colorBox: {
    width: 10,
    height: 10,
    display: 'inline-block',
    marginRight: 4,
    verticalAlign: 'middle',
  },
  header: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    paddingBottom: 2,
    textAlign: 'center',
  },
})

const VariantTooltip = observer(function VariantTooltip({
  source,
  x,
  y,
}: {
  source: TooltipSource
  x: number
  y: number
}) {
  const { classes } = useStyles()
  const heading = tooltipHeading(source)
  const rows = getTooltipRows(source)

  // a record whose band labels say everything has nothing left to show, as a
  // feature track's tooltip drops what its labels say
  return heading || rows.length > 0 ? (
    <BaseTooltip clientPoint={{ x, y }}>
      {heading ? (
        <div className={classes.header}>
          {source.sample?.rowColor ? (
            <div
              className={classes.colorBox}
              style={{ backgroundColor: source.sample.rowColor }}
            />
          ) : null}
          <b>{heading}</b>
        </div>
      ) : null}
      <table className={classes.table}>
        <tbody>
          {rows.map(({ key, label, value }) => (
            <tr key={key}>
              <td className={classes.keyCell}>{label}</td>
              <td className={classes.valueCell}>
                <SanitizedHTML html={value} className={classes.value} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </BaseTooltip>
  ) : null
})

export default VariantTooltip
