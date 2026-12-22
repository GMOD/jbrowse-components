import { useId, useMemo, useRef, useState } from 'react'

import { VerticalScrollbar } from '@jbrowse/core/ui'
import BaseTooltip from '@jbrowse/core/ui/BaseTooltip'
import { eventPoint } from '@jbrowse/core/util/eventPoint'
import { usePanelVirtualScroll } from '@jbrowse/core/util/usePanelVirtualScroll'
import DisplayChrome from '@jbrowse/display-kit/DisplayChrome'
import { openContextMenuFromEvent } from '@jbrowse/display-kit/DisplayContextMenu'
import { PointerLayer } from '@jbrowse/display-ui'
import { TreeSidebar } from '@jbrowse/tree-sidebar'
import { observer } from 'mobx-react'

import { MultiWayRenderer } from '../MultiWayRenderer.ts'
import LaneGeneLabels from './LaneGeneLabels.tsx'
import LaneHeaders from './LaneHeaders.tsx'
import LaneKeyRow from './LaneKeyRow.tsx'
import LaneTrackTitles from './LaneTrackTitles.tsx'
import LaneTrackTooltip from './LaneTrackTooltip.tsx'
import LaneUnelectedMarks from './LaneUnelectedMarks.tsx'
import StackScroll from './StackScroll.tsx'
import { useLaneSlide } from './useLaneSlide.ts'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { MouseTracker } from '@jbrowse/core/ui'

const CLICK_DRAG_THRESHOLD_PX = 5

const MultiWayBody = observer(function MultiWayBody({
  model,
  canvasRef,
  mouseTracker,
}: {
  model: MultiWaySyntenyDisplayModel
  canvasRef: (node: HTMLCanvasElement | null) => void
  mouseTracker: MouseTracker
}) {
  const { canvasWidthPx: width, height, hoverTarget, lanesFrozen } = model
  const canvasId = useId()
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)

  usePanelVirtualScroll(panel, model, model.lgv.scrollZoom)
  const slideLane = useLaneSlide(model, panel)

  return (
    <>
      <div
        ref={setPanel}
        style={{ position: 'absolute', top: 0, left: 0, width, height }}
        onPointerDown={slideLane}
      >
        <canvas
          id={canvasId}
          ref={canvasRef}
          style={{
            width,
            height,
            position: 'absolute',
            left: 0,
            top: 0,
            cursor:
              hoverTarget || model.laneTrackHover
                ? 'pointer'
                : lanesFrozen
                  ? 'grab'
                  : undefined,
          }}
        />
        <LaneUnelectedMarks model={model} />
        <LaneGeneLabels model={model} />
        <StackScroll model={model}>
          <LaneTrackTitles model={model} />
        </StackScroll>
        <LaneHeaders model={model} />
        <StackScroll model={model}>
          <LaneKeyRow model={model} />
        </StackScroll>
        {model.laneTree ? <TreeSidebar model={model} /> : null}
      </div>
      <VerticalScrollbar model={model} controlsId={canvasId} />
      <PointerLayer mouseTracker={mouseTracker}>
        {mouse =>
          mouse && hoverTarget ? (
            <BaseTooltip clientPoint={{ x: mouse.clientX, y: mouse.clientY }}>
              <div style={{ whiteSpace: 'pre-wrap' }}>{hoverTarget.label}</div>
            </BaseTooltip>
          ) : (
            <LaneTrackTooltip model={model} mouseState={mouse} />
          )
        }
      </PointerLayer>
    </>
  )
})

// A mark list rebuilds its backend on a canvas that never held a context, so
// the old backend's dispose cannot race the new one on a shared element
const markListKeys = new WeakMap<object, number>()
let markListCount = 0

function markListKey(markList: object) {
  const known = markListKeys.get(markList)
  if (known === undefined) {
    markListCount += 1
    markListKeys.set(markList, markListCount)
    return markListCount
  } else {
    return known
  }
}

const MultiWaySyntenyReactComponent = observer(
  function MultiWaySyntenyReactComponent({
    model,
  }: {
    model: MultiWaySyntenyDisplayModel
  }) {
    const { canvasWidthPx: width, markList } = model
    const factory = useMemo(
      () => (canvas: HTMLCanvasElement) => MultiWayRenderer(canvas, markList),
      [markList],
    )
    // only a press that stayed put opens what it pressed, not a pan's end
    const pressX = useRef<number | undefined>(undefined)
    return (
      <DisplayChrome
        model={model}
        factory={factory}
        testid="multiway-synteny-display"
        style={{ width, overflow: 'hidden' }}
        onPointerPosition={state => {
          model.setPointer(state)
        }}
        onMouseDown={event => {
          pressX.current = event.clientX
        }}
        onContextMenu={event => {
          const { clientX, clientY } = event
          model.setPointer({ ...eventPoint(event), clientX, clientY })
          const target = model.hoverTarget
          openContextMenuFromEvent(
            model,
            event,
            target?.loci?.length ? { clientX, clientY, target } : undefined,
          )
        }}
        onClick={event => {
          const pressed = pressX.current
          pressX.current = undefined
          if (
            pressed !== undefined &&
            Math.abs(event.clientX - pressed) < CLICK_DRAG_THRESHOLD_PX
          ) {
            const { clientX, clientY } = event
            model.setPointer({ ...eventPoint(event), clientX, clientY })
            model.selectHovered()
          }
        }}
      >
        {({ canvasRef, mouseTracker }) => (
          <MultiWayBody
            key={markListKey(markList)}
            model={model}
            canvasRef={canvasRef}
            mouseTracker={mouseTracker}
          />
        )}
      </DisplayChrome>
    )
  },
)

export default MultiWaySyntenyReactComponent
