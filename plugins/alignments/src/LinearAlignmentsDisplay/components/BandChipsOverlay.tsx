import { BandChip, BandChipRow } from '@jbrowse/display-kit/BandChips'
import { observer } from 'mobx-react'

import { bandChipLabel, bandChipTitle } from '../bandChips.ts'

import type { BandChipKey, BandChipRow as Row } from '../bandChips.ts'
import type { LinearAlignmentsDisplayModel } from '../model.ts'

function hideBand(model: LinearAlignmentsDisplayModel, key: BandChipKey) {
  if (key === 'coverage') {
    model.setShowCoverage(false)
  } else if (key === 'junctions') {
    model.setShowJunctions(false)
  } else if (key === 'readConnections') {
    model.setDrawnReadConnections('off')
  } else {
    model.setShowPileup(false)
  }
}

export const BandRowChips = observer(function BandRowChips({
  model,
  row,
}: {
  model: LinearAlignmentsDisplayModel
  row: Row
}) {
  return row.chips.map(key => (
    <BandChip
      key={key}
      label={bandChipLabel(key, model.readConnectionsMark, row.junctionsSplit)}
      title={bandChipTitle(key, row.junctionsSplit)}
      onHide={() => {
        hideBand(model, key)
      }}
    />
  ))
})

/**
 * Each band's chip at its top-left, ahead of a left-side axis, which stands
 * past it (`valueScales`), but for the row the topmost section chip carries
 * (`GroupLabelsOverlay`).
 */
const BandChipsOverlay = observer(function BandChipsOverlay({
  model,
}: {
  model: LinearAlignmentsDisplayModel
}) {
  return model.bandChipRowsOnScreen.map(({ row, top }) => (
    <BandChipRow key={row.band} top={top} testid={`band_chips_${row.band}`}>
      <BandRowChips model={model} row={row} />
    </BandChipRow>
  ))
})

export default BandChipsOverlay
