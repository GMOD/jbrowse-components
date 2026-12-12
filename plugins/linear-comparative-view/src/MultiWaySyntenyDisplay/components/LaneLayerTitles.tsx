import { FloatingText } from '@jbrowse/display-ui'
import { bandGroundColor, bandInk } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import { GENE_LABEL_FONT_PX } from '../laneLabels.ts'
import StackScroll from './StackScroll.tsx'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

const PlacedTitles = observer(function PlacedTitles({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  return model.laneLayerTitles.map(title => (
    <FloatingText
      key={title.key}
      data-testid="multiway-layer-title"
      x={4}
      y={title.top}
      color={bandInk().text}
      fontSize={GENE_LABEL_FONT_PX}
      halo={bandGroundColor()}
    >
      {title.text}
    </FloatingText>
  ))
})

const LaneLayerTitles = observer(function LaneLayerTitles({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  return (
    <StackScroll model={model}>
      <PlacedTitles model={model} />
    </StackScroll>
  )
})

export default LaneLayerTitles
