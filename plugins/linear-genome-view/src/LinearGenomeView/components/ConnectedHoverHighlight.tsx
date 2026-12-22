import { getSession, isSessionModelWithWidgets } from '@jbrowse/core/util'
import { observer } from 'mobx-react'

import HoverPositionHighlight from './HoverPositionHighlight.tsx'

import type { LinearGenomeViewModel } from '../model.ts'
import type { HoverHighlightPosition } from './HoverPositionHighlight.tsx'

const ConnectedHoverHighlight = observer(function ConnectedHoverHighlight({
  model,
  getPosition,
}: {
  model: LinearGenomeViewModel
  getPosition: (
    widget: unknown,
    viewId: string,
  ) => HoverHighlightPosition | undefined
}) {
  const session = getSession(model)
  return !isSessionModelWithWidgets(session) ? null : (
    <>
      {[...session.widgets].flatMap(([id, widget]) => {
        const position = getPosition(widget, model.id)
        return position
          ? [
              <HoverPositionHighlight
                key={`hover-${id}`}
                model={model}
                position={position}
              />,
            ]
          : []
      })}
    </>
  )
})

export default ConnectedHoverHighlight
