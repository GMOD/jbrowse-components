import { useEffect, useRef } from 'react'

import { isClaimedPress } from '@jbrowse/core/util/pressOwner'
import { transaction } from 'mobx'

import type { LinearGenomeViewModel } from '../index.ts'
import type React from 'react'

const PAN_CLICK_THRESHOLD_PX = 4

const PAN_DRAGGING_ATTR = 'data-pan-dragging'
const PAN_MOVED_ATTR = 'data-pan-moved'

interface Point {
  x: number
  y: number
}

interface Gesture {
  join: (event: React.PointerEvent) => void
  cancel: () => void
}

function pointOf(event: { clientX: number; clientY: number }): Point {
  return { x: event.clientX, y: event.clientY }
}

/**
 * The host must set `touch-action`, or no pointer stream arrives. Window listeners
 * go on in the press handler so an early release still finds them.
 */
export function useSideScroll(model: LinearGenomeViewModel) {
  const gestureRef = useRef<Gesture | undefined>(undefined)

  useEffect(
    () => () => {
      gestureRef.current?.cancel()
    },
    [],
  )

  // cleared in capture phase: a track may stop the press bubbling
  function onPointerDownCapture(event: React.PointerEvent) {
    if (!gestureRef.current) {
      event.currentTarget.removeAttribute(PAN_MOVED_ATTR)
    }
  }

  function onPointerDown(event: React.PointerEvent) {
    const host = event.currentTarget
    if (gestureRef.current) {
      gestureRef.current.join(event)
      return
    }
    if (event.shiftKey || event.button !== 0 || !event.isPrimary) {
      return
    }
    if (isClaimedPress(event)) {
      return
    }

    const left = host.getBoundingClientRect().left
    const startX = event.clientX
    const pointers = new Map([[event.pointerId, pointOf(event)]])
    let applied = new Map(pointers)
    let frame: number | undefined

    function blockSelection(e: Event) {
      if (e.target instanceof Node && host.contains(e.target)) {
        e.preventDefault()
      }
    }

    function flush() {
      frame = undefined
      const [a, b] = [...pointers.keys()]
      const curr1 = pointers.get(a!)!
      const prev1 = applied.get(a!)!
      if (b === undefined) {
        if (curr1.x !== prev1.x) {
          model.horizontalScroll(prev1.x - curr1.x)
        }
      } else {
        const curr2 = pointers.get(b)!
        const prev2 = applied.get(b)!
        const prevSpread = Math.hypot(prev1.x - prev2.x, prev1.y - prev2.y)
        const spread = Math.hypot(curr1.x - curr2.x, curr1.y - curr2.y)
        const prevMid = (prev1.x + prev2.x) / 2
        const mid = (curr1.x + curr2.x) / 2
        transaction(() => {
          if (prevSpread > 0 && spread > 0) {
            model.zoomTo((model.bpPerPx * prevSpread) / spread, prevMid - left)
          }
          if (mid !== prevMid) {
            model.horizontalScroll(prevMid - mid)
          }
        })
      }
      applied = new Map(pointers)
    }

    // apply what is queued before the set of fingers changes, or the view jumps
    function settle() {
      if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
        flush()
      }
    }

    function move(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) {
        return
      }
      pointers.set(e.pointerId, pointOf(e))
      if (Math.abs(e.clientX - startX) > PAN_CLICK_THRESHOLD_PX) {
        host.setAttribute(PAN_MOVED_ATTR, '')
      }
      frame ??= window.requestAnimationFrame(flush)
    }

    function end(applyQueued: boolean) {
      if (applyQueued) {
        settle()
      } else if (frame !== undefined) {
        window.cancelAnimationFrame(frame)
      }
      host.removeAttribute(PAN_DRAGGING_ATTR)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('selectstart', blockSelection, true)
      gestureRef.current = undefined
    }

    // pointercancel too: the browser cancels a touch it takes over to scroll
    function release(e: PointerEvent) {
      if (!pointers.has(e.pointerId)) {
        return
      }
      if (pointers.size > 1) {
        settle()
        pointers.delete(e.pointerId)
        applied.delete(e.pointerId)
      } else {
        end(true)
      }
    }

    host.setAttribute(PAN_DRAGGING_ATTR, '')
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('selectstart', blockSelection, true)
    gestureRef.current = {
      join(e) {
        if (e.pointerType !== 'touch' || pointers.size > 1) {
          return
        }
        settle()
        pointers.set(e.pointerId, pointOf(e))
        applied = new Map(pointers)
        host.setAttribute(PAN_MOVED_ATTR, '')
        model.cancelZoomAnimation()
      },
      cancel() {
        end(false)
      },
    }
  }

  // a pan's closing click would otherwise open the feature under it
  function onClickCapture(event: React.MouseEvent) {
    if (event.currentTarget.hasAttribute(PAN_MOVED_ATTR)) {
      event.stopPropagation()
    }
  }

  return { onPointerDownCapture, onPointerDown, onClickCapture }
}
