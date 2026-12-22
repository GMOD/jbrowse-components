import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { rowLabels } from '../../MultiLevelRubberband/rowLabel.ts'
import HeaderSearchBoxes from './HeaderSearchBoxes.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

const useStyles = makeStyles()({
  searchBoxContainer: {
    display: 'flex',
    flexWrap: 'wrap',
    overflowX: 'auto',
    minWidth: 0,
    gap: '4px 12px',
  },
  vertical: {
    display: 'grid',
    gridTemplateColumns: 'auto auto 1fr',
    columnGap: 4,
    '& > span': {
      display: 'contents',
    },
  },
})

const HeaderSearchBoxRow = observer(function HeaderSearchBoxRow({
  views,
  sideBySide,
}: {
  views: LinearGenomeViewModel[]
  sideBySide: boolean
}) {
  const { classes } = useStyles()
  const labels = rowLabels(views)
  return (
    <span
      className={cx(
        classes.searchBoxContainer,
        !sideBySide && classes.vertical,
      )}
    >
      {views.map((view, idx) => (
        <HeaderSearchBoxes key={view.id} view={view} label={labels[idx]!} />
      ))}
    </span>
  )
})

export default HeaderSearchBoxRow
