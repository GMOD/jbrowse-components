import { FloatingText } from '@jbrowse/display-ui'
import { bandGroundColor, bandPalette } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

/** Why a strip is blank, printed in the band it leaves empty. */
const LaneStripNotes = observer(function LaneStripNotes({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  return model.laneStripNotes.map(({ key, text, top, fontSize }) => (
    <FloatingText
      key={key}
      data-testid="multiway-strip-note"
      x={model.treeGutterPx + 4}
      y={top}
      color={bandPalette.text.secondary}
      fontSize={fontSize}
      halo={bandGroundColor()}
    >
      {text}
    </FloatingText>
  ))
})

export default LaneStripNotes
