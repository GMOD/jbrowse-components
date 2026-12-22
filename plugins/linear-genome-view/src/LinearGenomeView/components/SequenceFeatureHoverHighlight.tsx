import { observer } from 'mobx-react'

import ConnectedHoverHighlight from './ConnectedHoverHighlight.tsx'
import HoverPositionHighlight from './HoverPositionHighlight.tsx'

import type { LinearGenomeViewModel } from '../index.ts'
import type {
  BaseFeatureWidgetModel,
  SequenceHoverPosition,
} from '@jbrowse/core/BaseFeatureWidget'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'

function isFeatureWidgetForView(
  w: unknown,
  viewId: string,
): w is BaseFeatureWidgetModel {
  const candidate = w as Partial<BaseFeatureWidgetModel> | null
  return (
    !!candidate &&
    !!candidate.sequenceFeatureDetails &&
    candidate.view?.id === viewId
  )
}

function displayHoverPosition(
  display: LinearDisplayModel & {
    sequenceHoverPosition?: SequenceHoverPosition
  },
) {
  return display.sequenceHoverPosition
}

const SequenceFeatureHoverHighlight = observer(
  function SequenceFeatureHoverHighlight({
    model,
  }: {
    model: LinearGenomeViewModel
  }) {
    return (
      <>
        <ConnectedHoverHighlight
          model={model}
          getPosition={(widget, viewId) =>
            isFeatureWidgetForView(widget, viewId)
              ? widget.sequenceHoverPosition
              : undefined
          }
        />
        {model.tracks
          .flatMap((track): LinearDisplayModel[] => track.displays)
          .flatMap(display => {
            const position = displayHoverPosition(display)
            return position
              ? [
                  <HoverPositionHighlight
                    key={`hover-${display.id}`}
                    model={model}
                    position={position}
                  />,
                ]
              : []
          })}
      </>
    )
  },
)

export default SequenceFeatureHoverHighlight
