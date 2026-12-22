import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { rowLabels } from '../../MultiLevelRubberband/rowLabel.ts'
import HeaderSearchBoxes from './HeaderSearchBoxes.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

const useStyles = makeStyles()({
  searchBoxContainer: {
    display: 'flex',
    flexWrap: 'wrap',
    // scroll rather than clip when one row's search box exceeds the bar width
    overflowX: 'auto',
    minWidth: 0,
    gap: '4px 12px',
  },
  // stacked, the names, boxes and widths line up in columns
  vertical: {
    display: 'grid',
    gridTemplateColumns: 'auto auto 1fr',
    columnGap: 4,
    '& > span': {
      display: 'contents',
    },
  },
})

// The whole search-box strip of a header that stacks several linear genome
// views: one box per row, laid out side by side or in a column. `sideBySide` is
// the caller's, because where the choice is remembered differs — each container
// keys its own `useSearchBoxPrefs` under its own storage prefix.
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
