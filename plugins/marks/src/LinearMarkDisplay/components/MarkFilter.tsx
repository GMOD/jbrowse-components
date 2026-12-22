import DeleteIcon from '@mui/icons-material/Delete'
import { IconButton, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { filterEntryText } from '../plotEdit.ts'
import { MarkSlotProblems } from './MarkProblems.tsx'

import type { MarkProblemIndex } from '../markProblemIndex.ts'

/** What a mark's own `filter` keeps, an entry to a row, each removable. */
const MarkFilter = observer(function MarkFilter({
  entries,
  at,
  problems,
  onRemove,
}: {
  entries: readonly unknown[]
  at: number
  problems: MarkProblemIndex
  onRemove: (entry: number) => void
}) {
  return entries.length > 0 ? (
    <div data-testid="mark-filter">
      <Typography variant="subtitle2">Draws only features where</Typography>
      {entries.map((entry, i) => (
        // eslint-disable-next-line @eslint-react/no-array-index-key -- an entry has no identity but its place
        <div key={i}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ flex: 1 }}>{filterEntryText(entry)}</span>
            <IconButton
              aria-label={`remove filter ${i + 1}`}
              onClick={() => {
                onRemove(i)
              }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </div>
          <MarkSlotProblems problems={problems.under(at, `filter.${i}`)} />
        </div>
      ))}
    </div>
  ) : null
})

export default MarkFilter
