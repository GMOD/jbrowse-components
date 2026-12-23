import { useEffect, useRef, useState } from 'react'

import { createFrameCoalescer } from '@jbrowse/core/util/frameCoalescer'
import { normalizeWheelDelta } from '@jbrowse/core/util/wheelZoom'

import { RingPointer } from '../../rings/ringPointer.ts'
import { wheelTurn, wheelZoomLog } from '../navigation.ts'

import type { RingPointerEvent } from '../../rings/ringPointer.ts'
import type { CircularViewModel } from '../model.ts'
import type { ContextMenuAnchor } from '@jbrowse/core/ui/ContextMenu'

// how far a press travels before it rotates rather than clicks
const DRAG_THRESHOLD_PX = 4

// a pointer's offset from the circle's middle in the screen frame
function offsetFromCenter(
  model: CircularViewModel,
  rect: DOMRect,
  { clientX, clientY }: { clientX: number; clientY: number },
) {
  const [cx, cy] = model.circleCenterXY
  return [clientX - rect.left - cx, clientY - rect.top - cy] as const
}

/**
 * The circle's gestures: a wheel zooms about the pointer or rotates, a drag
 * rotates, a pointer reaches the ring, ideogram band or chord under it, and a
 * click of either button on a chromosome opens its menu.
 */
export function useCircularInteraction(model: CircularViewModel) {
  const containerRef = useRef<HTMLDivElement>(null)
  const lastAngleRef = useRef(0)
  const pressRef = useRef<{ x: number; y: number } | undefined>(undefined)
  const [isDragging, setIsDragging] = useState(false)
  const ringPointerRef = useRef<RingPointer | undefined>(undefined)
  const ringPointer = (ringPointerRef.current ??= new RingPointer(
    model.ringHost,
  ))
  const draggedRef = useRef(false)
  const [chromosomeMenu, setChromosomeMenu] = useState<
    (ContextMenuAnchor & { key: string }) | undefined
  >(undefined)

  useEffect(() => {
    return () => {
      model.setHover(undefined)
    }
  }, [model])

  // non-passive, to preventDefault; one model write per frame, and the
  // coalescer's cancel keeps a view closed mid-fling from flushing into a dead
  // node
  useEffect(() => {
    const el = containerRef.current
    if (!el) {
      return
    }
    const frame = createFrameCoalescer()
    let rotatePx = 0
    let zoomLog = 0
    let anchor: readonly [number, number] = [0, 0]
    const onWheel = (event: WheelEvent) => {
      if (!frame.pending) {
        // once per frame: getBoundingClientRect forces a reflow
        anchor = offsetFromCenter(model, el.getBoundingClientRect(), event)
      }
      const [dx, dy] = anchor
      if (Math.hypot(dx, dy) > model.radiusPx + model.effectivePaddingPx) {
        return
      }
      event.preventDefault()
      const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode)
      const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode)
      const pinch = event.ctrlKey || event.metaKey
      // the dominant axis only, so a swipe's noise neither zooms nor rotates
      if (!pinch && Math.abs(deltaX) > Math.abs(deltaY)) {
        rotatePx += deltaX
      } else {
        zoomLog += wheelZoomLog(deltaY, pinch)
      }
      frame.schedule(() => {
        const [ax, ay] = anchor
        ringPointerRef.current?.leave()
        model.setHover(undefined)
        if (rotatePx) {
          model.rotate(wheelTurn(rotatePx, model.radiusPx))
        }
        if (zoomLog) {
          model.zoomToPoint(model.bpPerPx * Math.exp(zoomLog), ax, ay)
        }
        rotatePx = 0
        zoomLog = 0
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      frame.cancel()
    }
  }, [model])

  const angleFromCenter = (clientX: number, clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect()
    const [dx, dy] = offsetFromCenter(model, rect, { clientX, clientY })
    return Math.atan2(dy, dx)
  }

  // a ring takes the pointer first, then an ideogram band, then the chord
  // under it, which the highlight paths and the tooltip read off the model
  const routePointer = (
    event: React.MouseEvent<SVGSVGElement>,
    type: RingPointerEvent,
  ) => {
    const rect = containerRef.current!.getBoundingClientRect()
    const [dx, dy] = offsetFromCenter(model, rect, event)
    const { clientX, clientY } = event
    const onRing = ringPointer.move(clientX, clientY, dx, dy, rect, type)
    if (onRing !== undefined) {
      model.setHover(undefined)
      return onRing
    }
    const band = model.bandAt(dx, dy)
    const hit = band === undefined ? model.chordAt(dx, dy) : undefined
    if (type === 'mousemove') {
      model.setHover(
        band !== undefined
          ? { kind: 'band', key: band }
          : hit
            ? { kind: 'chord', ...hit }
            : undefined,
        clientX,
        clientY,
      )
    } else if (band !== undefined && model.chromosomeMenuItems(band).length) {
      model.setHover(undefined)
      setChromosomeMenu({ clientX, clientY, key: band })
      return false
    } else if (type === 'click' && hit) {
      hit.display.clickFeature(hit.feature)
    }
    return undefined
  }

  const leaveFigure = () => {
    ringPointer.leave()
    model.setHover(undefined)
  }

  // on pointercancel too: an interrupted touch drag fires no pointerup
  const endDrag = (event: React.PointerEvent<SVGSVGElement>) => {
    pressRef.current = undefined
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setIsDragging(false)
  }

  return {
    containerRef,
    isDragging,
    chromosomeMenu,
    closeChromosomeMenu: () => {
      setChromosomeMenu(undefined)
    },
    figureProps: {
      // primary button only, so a right-drag does not spin the figure
      onPointerDown: (event: React.PointerEvent<SVGSVGElement>) => {
        if (event.button !== 0) {
          return
        }
        draggedRef.current = false
        pressRef.current = { x: event.clientX, y: event.clientY }
        lastAngleRef.current = angleFromCenter(event.clientX, event.clientY)
      },
      onPointerMove: (event: React.PointerEvent<SVGSVGElement>) => {
        const press = pressRef.current
        if (!press) {
          routePointer(event, 'mousemove')
          return
        }
        // a press released off this svg never reached endDrag
        if (event.buttons === 0) {
          pressRef.current = undefined
          return
        }
        if (!isDragging) {
          if (
            Math.hypot(event.clientX - press.x, event.clientY - press.y) <
            DRAG_THRESHOLD_PX
          ) {
            return
          }
          // captured only once dragging: a capture on pointerdown retargets the
          // closing click, which the error ring's Retry under the figure needs
          event.currentTarget.setPointerCapture(event.pointerId)
          draggedRef.current = true
          leaveFigure()
          setIsDragging(true)
        }
        const angle = angleFromCenter(event.clientX, event.clientY)
        let delta = angle - lastAngleRef.current
        if (delta > Math.PI) {
          delta -= 2 * Math.PI
        } else if (delta < -Math.PI) {
          delta += 2 * Math.PI
        }
        model.rotate(delta)
        lastAngleRef.current = angle
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onPointerLeave: leaveFigure,
      onClick: (event: React.MouseEvent<SVGSVGElement>) => {
        if (!draggedRef.current) {
          routePointer(event, 'click')
        }
      },
      onContextMenu: (event: React.MouseEvent<SVGSVGElement>) => {
        if (isDragging || routePointer(event, 'contextmenu') === false) {
          event.preventDefault()
        }
      },
    },
  }
}
