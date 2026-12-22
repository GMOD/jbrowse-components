import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import { Button, IconButton, List, ListItemButton } from '@mui/material'
import { observer } from 'mobx-react'

import { addMark, markSummary, moveMark, removeMark } from '../markEdit.ts'
import { worstLevel } from '../markProblemIndex.ts'
import {
  DENSITY_TAKES_OVER_BP_PER_PX,
  duplicateMark,
  withDensityMark,
} from '../plotEdit.ts'

import type { DraftMark } from '../markEdit.ts'
import type { MarkPlot } from '../markPlot.ts'
import type { MarkProblemIndex } from '../markProblemIndex.ts'

/**
 * The marks in paint order — a later one draws over an earlier one — each a
 * summary of what it reads and a mark of its worst problem. Add appends a mark
 * at its defaults rather than asking for a type first: the type select is the
 * first control in the pane beside this, and the rules say at once what the
 * new mark still needs. Add zoomed-out density appends a count per bin that
 * draws from far out, and hands every mark with no zoom range of its own the
 * closer zooms, so the two never draw together.
 */
const MarkList = observer(function MarkList({
  marks,
  plot,
  selected,
  problems,
  onSelect,
  onChange,
}: {
  marks: readonly DraftMark[]
  plot: MarkPlot
  selected: number
  problems: MarkProblemIndex
  onSelect: (index: number) => void
  onChange: (marks: DraftMark[]) => void
}) {
  return (
    <div>
      <List dense disablePadding data-testid="mark-list">
        {marks.map((mark, index) => {
          const worst = worstLevel(problems.forMark(index))
          return (
            <ListItemButton
              // eslint-disable-next-line @eslint-react/no-array-index-key -- a mark has no identity but its place, which is its paint order
              key={index}
              selected={index === selected}
              onClick={() => {
                onSelect(index)
              }}
              data-testid={`mark-row-${index}`}
            >
              <span style={{ flex: 1 }}>{markSummary(mark)}</span>
              {worst ? (
                <span data-testid={`mark-row-${index}-${worst}`}>
                  {worst === 'error' ? '⨯' : '⚠'}
                </span>
              ) : null}
              <IconButton
                aria-label={`move mark ${index + 1} up`}
                disabled={index === 0}
                onClick={event => {
                  event.stopPropagation()
                  onChange(moveMark(marks, index, -1))
                  onSelect(index - 1)
                }}
              >
                <ArrowUpwardIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={`move mark ${index + 1} down`}
                disabled={index === marks.length - 1}
                onClick={event => {
                  event.stopPropagation()
                  onChange(moveMark(marks, index, 1))
                  onSelect(index + 1)
                }}
              >
                <ArrowDownwardIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={`duplicate mark ${index + 1}`}
                onClick={event => {
                  event.stopPropagation()
                  onChange(duplicateMark(marks, index))
                  onSelect(index + 1)
                }}
              >
                <ContentCopyIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={`remove mark ${index + 1}`}
                onClick={event => {
                  event.stopPropagation()
                  onChange(removeMark(marks, index))
                  onSelect(
                    Math.max(
                      0,
                      Math.min(
                        index < selected ? selected - 1 : selected,
                        marks.length - 2,
                      ),
                    ),
                  )
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </ListItemButton>
          )
        })}
      </List>
      <Button
        onClick={() => {
          onChange(addMark(marks))
          onSelect(marks.length)
        }}
      >
        Add mark
      </Button>
      <Button
        title={`A count per bin, drawn from ${DENSITY_TAKES_OVER_BP_PER_PX} bp per px out, the marks above drawn closer in`}
        onClick={() => {
          onChange(withDensityMark(marks, plot))
          onSelect(marks.length)
        }}
      >
        Add zoomed-out density
      </Button>
    </div>
  )
})

export default MarkList
