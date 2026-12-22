import { ActionLink } from '@jbrowse/core/ui'
import { observer } from 'mobx-react'

import type { GridRow, SpreadsheetModel } from '../SpreadsheetModel.tsx'

const MateCell = observer(function MateCell({
  model,
  row,
}: {
  model: SpreadsheetModel
  row: GridRow
}) {
  const { mate } = row.derived
  return mate && model.assemblyName ? (
    // the row's own click opens both of its ends
    <span
      onClick={event => {
        event.stopPropagation()
      }}
    >
      <ActionLink
        onClick={() => {
          model.openRow(row, 'mate')
        }}
      >
        {mate}
      </ActionLink>
    </span>
  ) : (
    <>{mate}</>
  )
})

export default MateCell
