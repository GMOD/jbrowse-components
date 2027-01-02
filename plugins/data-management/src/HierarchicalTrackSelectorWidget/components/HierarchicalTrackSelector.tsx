import { Suspense, lazy } from 'react'

import { makeStyles } from '@jbrowse/core/util/tss-react'
import useMeasure from '@jbrowse/core/util/useMeasure'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import {
  shownFields,
  tableMenuItems,
} from '../../TrackTable/components/tableLayout.ts'
import { noMatchingTracksMessage } from '../../TrackTable/components/util.ts'
import HierarchicalHeader from './tree/HierarchicalHeader.tsx'
import HierarchicalTree from './tree/HierarchicalTree.tsx'

import type { HierarchicalTrackSelectorModel } from '../model.ts'

const TrackTableGrid = lazy(
  () => import('../../TrackTable/components/TrackTableGrid.tsx'),
)

const useStyles = makeStyles()(theme => ({
  container: {
    display: 'flex',
    flexDirection: 'column',
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
  tableBody: {
    padding: theme.spacing(0, 1, 1, 0.5),
  },
  empty: {
    margin: theme.spacing(1, 2),
  },
  emptyInGroup: {
    marginLeft: theme.spacing(3.5),
  },
}))

// a Favorites or Recent group row stays over its empty list, with the line
// that says so inside it; a connection's row stays over a filter that keeps
// nothing
const TrackTree = observer(function TrackTree({
  model,
  height,
}: {
  model: HierarchicalTrackSelectorModel
  height: number
}) {
  const { classes, cx } = useStyles()
  const { rows, trackList, treeHeight } = model
  const { allRows, matchCounts } = model.trackTable
  const inGroup = trackList !== 'all'
  const empty =
    rows.length === 0 ||
    matchCounts?.matched === 0 ||
    (inGroup && allRows.length === 0)
  const message = empty
    ? allRows.length > 0
      ? noMatchingTracksMessage
      : model.emptyListMessage
    : undefined
  return (
    <>
      {/* mounted even with no rows, since it holds the scroll offset that
      clearing the filter goes back to */}
      <HierarchicalTree
        height={message ? Math.min(treeHeight, height) : height}
        model={model}
      />
      {message ? (
        <Typography
          variant="body2"
          color="textSecondary"
          className={cx(classes.empty, inGroup && classes.emptyInGroup)}
        >
          {message}
        </Typography>
      ) : null}
    </>
  )
})

/**
 * One header over both modes, so the filter box and the Tree | Table toggle
 * keep their focus across a switch; the body below is measured once for
 * either the tree's height or the table's width. Slid out wide, the table
 * adds the fields most tracks have, each at its measured width, scrolling
 * sideways
 */
const HierarchicalTrackSelector = observer(function HierarchicalTrackSelector({
  model,
  toolbarHeight = 0,
}: {
  model: HierarchicalTrackSelectorModel
  toolbarHeight?: number
}) {
  const { classes, cx } = useStyles()
  const [ref, { width, height }] = useMeasure()
  const { showTable, trackTable } = model
  const wide = model.tableWide
  const fields = wide
    ? trackTable.wideColumns
    : width
      ? shownFields(trackTable, width)
      : ['name']
  return (
    <div
      className={classes.container}
      style={{ height: `calc(100% - ${toolbarHeight}px)` }}
    >
      <HierarchicalHeader
        model={model}
        tableMenuItems={
          showTable
            ? () => tableMenuItems(model, trackTable, fields)
            : undefined
        }
      />
      <div
        ref={ref}
        className={cx(classes.body, showTable && classes.tableBody)}
      >
        {showTable ? (
          width ? (
            // its own boundary, so the header's filter box keeps its focus
            // while the table's chunk loads
            <Suspense fallback={null}>
              <TrackTableGrid
                model={model}
                table={trackTable}
                fields={fields}
                width={width}
                emptyMessage={model.emptyListMessage}
                naturalWidths={wide}
              />
            </Suspense>
          ) : null
        ) : height ? (
          <TrackTree model={model} height={height} />
        ) : null}
      </div>
    </div>
  )
})

export default HierarchicalTrackSelector
