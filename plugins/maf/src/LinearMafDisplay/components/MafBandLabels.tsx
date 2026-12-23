import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { getFillProps } from '@jbrowse/core/util'
import {
  BandChip,
  BandChipRow,
  bandChipsShown,
} from '@jbrowse/display-kit/BandChips'
import { GROUP_LABEL_INSET_X } from '@jbrowse/display-kit/groupLabelStyle'
import { observer } from 'mobx-react'

import type { LinearMafDisplayModel } from '../stateModel.ts'

const FONT_SIZE = 9
// SVG `<text>` is placed by its baseline, a line and a px under the band top.
const BASELINE_OFFSET = FONT_SIZE + 1

/**
 * The band titles for the SVG export, as plain text where the plot starts, right
 * of the axis the export parks outside it: the export draws no controls.
 * `model.bandLabels` decides what is titled.
 */
export function SvgMafBandLabels({
  labels,
  contentLeft,
}: {
  labels: { text: string; top: number }[]
  contentLeft: number
}) {
  const palette = usePalette()
  return (
    <>
      {labels.map(({ text, top }) => (
        <text
          key={text}
          x={contentLeft + GROUP_LABEL_INSET_X}
          y={top + BASELINE_OFFSET}
          fontSize={FONT_SIZE}
          {...getFillProps(palette.text.secondary)}
        >
          {text}
        </text>
      ))}
    </>
  )
}

/**
 * Each band's chip at its top-left, ahead of its y axis, which stands past it
 * (`valueScales`), whose × hides the band as its Show menu row does.
 */
const MafBandLabels = observer(function MafBandLabels({
  model,
}: {
  model: LinearMafDisplayModel
}) {
  const labels = bandChipsShown(model) ? model.bandLabels : []
  return labels.map(({ band, text, top }) => (
    <BandChipRow key={band} top={top + 1} testid={`band_chips_${band}`}>
      <BandChip
        label={text}
        onHide={() => {
          if (band === 'coverage') {
            model.setShowCoverage(false)
          } else {
            model.setShowConservation(false)
          }
        }}
      />
    </BandChipRow>
  ))
})

export default MafBandLabels
