import MarkTooltip from '@jbrowse/plugin-marks/MarkTooltip'
import { observer } from 'mobx-react'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { MouseState } from '@jbrowse/core/ui'
import type { MarkEncoding } from '@jbrowse/core/util/markEncoding'
import type { FacetLayout } from '@jbrowse/plugin-marks'

const NO_FACET: FacetLayout = {
  field: '',
  sections: [],
  rowCount: 0,
  bandOf: new Map(),
  rows: false,
}

/**
 * The mark display's hover box over the lane track mark under the pointer:
 * its locus and each channel it encodes, read off the request its lane's
 * payload came back under.
 */
const LaneTrackTooltip = observer(function LaneTrackTooltip({
  model,
  mouseState,
}: {
  model: MultiWaySyntenyDisplayModel
  mouseState: MouseState | undefined
}) {
  const hover = model.laneTrackHover
  const encodings: MarkEncoding[] = []
  const encoding = hover?.request?.layers[hover.layer]?.encoding
  if (hover && encoding) {
    encodings[hover.hit.markIndex] = encoding
  }
  return (
    <MarkTooltip
      model={{
        hoveredFeature: hover?.hit,
        heading: hover?.heading,
        showTooltip: true,
        encodings,
        legendSections: model.laneTrackLegendSections,
        facetLayout: NO_FACET,
        drawnRows: [],
        rowTable: undefined,
      }}
      mouseState={mouseState}
    />
  )
})

export default LaneTrackTooltip
