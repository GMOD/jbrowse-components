import { useEffect, useMemo, useRef } from 'react'

import { useEventCallback } from './useEventCallback.ts'

import type React from 'react'

type PointerRelease = Pick<
  React.PointerEvent,
  'type' | 'pointerId' | 'clientX' | 'clientY'
>

function lastSeen({ type, pointerId, clientX, clientY }: PointerRelease) {
  return { type, pointerId, clientX, clientY }
}

/**
 * Pointer-capture drag lifecycle shared by draggable UI (resize handles,
 * scrollbars, rubberbands, pan). On pointerdown it captures the pointer on the
 * event's element, so the returned `onPointerMove`/`onPointerUp` fire on that
 * same element even when the pointer leaves it. An element that unmounts
 * mid-drag (a scrollbar whose content now fits) loses the capture and hears no
 * release, so the end of the drag is also taken from the window, and
 * `onDragEnd` gets whichever event ended it. A component that unmounts
 * mid-drag ends it too, as a `pointercancel` where the pointer last was, so
 * act on a release only where `event.type` is `pointerup`.
 *
 * `onDrag` gets the live React pointer event. React nulls `event.currentTarget`
 * after the handler returns, so snapshot `clientX`/`clientY` (and any target
 * geometry) into locals synchronously before deferring work into a
 * requestAnimationFrame.
 *
 * **One drag belongs to one pointer, and only a primary press starts it.**
 * `pointerdown` fires for a right-click and for every extra finger, and a
 * handler that takes them all reads as two different bugs: a right-press starts
 * a drag that then runs under its own context menu, and a second finger landing
 * mid-drag re-anchors the gesture, so the next move jumps by the distance
 * between the two fingers. Tracking which pointer owns the drag is also what
 * makes the move handler safe, since an uncaptured second pointer over the same
 * element reports moves to it. `usePanZoom` guards its own pan the same way.
 *
 * **Put it only on an element with nothing clickable inside.** A browser sends
 * a captured press's click and double-click to the capturing element, so a
 * button or a double-click target inside it never hears its own. A draggable
 * element with clickable children captures once the press becomes a drag, as
 * `useSectionDrag`, `usePanZoom` and `usePointerGesture`'s `slopPx` do; jsdom
 * has no capture, so only a browser test sees the difference.
 *
 * The handlers keep their identity across renders, so a memoized child given
 * them re-renders for nothing else.
 *
 * The caller still owns `touch-action: none` on the element — without it the
 * browser claims a touch drag as a page scroll and no pointer stream arrives at
 * all. It stays a style rather than riding in the returned props because a
 * caller's own `style` would silently replace it.
 */
export function usePointerDrag({
  onDragStart,
  onDrag,
  onDragEnd,
}: {
  onDragStart?: (event: React.PointerEvent) => void
  onDrag: (event: React.PointerEvent) => void
  onDragEnd?: (event: PointerRelease) => void
}) {
  const activeRef = useRef<PointerRelease | undefined>(undefined)
  const listenersRef = useRef<AbortController | undefined>(undefined)
  const startStable = useEventCallback((event: React.PointerEvent) => {
    onDragStart?.(event)
  })
  const dragStable = useEventCallback(onDrag)
  const endStable = useEventCallback((event: PointerRelease) => {
    onDragEnd?.(event)
  })

  useEffect(
    () => () => {
      listenersRef.current?.abort()
      const active = activeRef.current
      if (active) {
        activeRef.current = undefined
        endStable({ ...active, type: 'pointercancel' })
      }
    },
    [endStable],
  )

  return useMemo(() => {
    function stop(event: PointerRelease) {
      if (activeRef.current?.pointerId === event.pointerId) {
        activeRef.current = undefined
        listenersRef.current?.abort()
        endStable(event)
      }
    }
    return {
      onPointerDown: (event: React.PointerEvent) => {
        if (event.button !== 0 || activeRef.current) {
          return
        }
        activeRef.current = lastSeen(event)
        event.currentTarget.setPointerCapture(event.pointerId)
        const listeners = new AbortController()
        listenersRef.current = listeners
        const options = { capture: true, signal: listeners.signal }
        window.addEventListener('pointerup', stop, options)
        window.addEventListener('pointercancel', stop, options)
        startStable(event)
      },
      onPointerMove: (event: React.PointerEvent) => {
        if (activeRef.current?.pointerId === event.pointerId) {
          activeRef.current = lastSeen(event)
          dragStable(event)
        }
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    }
  }, [startStable, dragStable, endStable])
}
