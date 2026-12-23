import { useEffect, useRef, useState } from 'react'

import { useEventCallback } from '@jbrowse/core/util/useEventCallback'

import { dropLineTop, sectionAt } from './sectionDrag.ts'

import type React from 'react'

const DRAG_THRESHOLD_PX = 4

interface Press {
  pointerId: number
  key: string
  pill: HTMLElement
  startY: number
  originY: number
  // Where a drop lands, once the press has become a drag
  ontoKey?: string
  moved: boolean
  listeners: AbortController
}

/**
 * Drag a section chip onto another to reorder. The window follows the press,
 * since a chip that scrolls away or refetches mid-drag unmounts and hears no
 * more of it. The pill takes pointer capture only once the press becomes a
 * drag: a browser sends the click of a captured press to the capturing pill,
 * so capturing on pointerdown would starve the hide and collapse buttons
 * inside it. A drag swallows the click it would deliver to the chip button it
 * started on.
 */
export function useSectionDrag(
  sections: readonly { key: string; top: number; height: number }[],
  onMove: ((key: string, ontoKey: string) => void) | undefined,
) {
  const [drag, setDrag] = useState<{ key: string; ontoKey: string }>()
  const pressRef = useRef<Press | undefined>(undefined)
  const swallowClickRef = useRef(false)

  useEffect(
    () => () => {
      pressRef.current?.listeners.abort()
    },
    [],
  )

  function pressOf(event: { pointerId: number }) {
    const press = pressRef.current
    return press?.pointerId === event.pointerId ? press : undefined
  }

  function startDrag(press: Press) {
    press.moved = true
    if (press.pill.isConnected) {
      press.pill.setPointerCapture(press.pointerId)
    }
  }

  const follow = useEventCallback((event: PointerEvent) => {
    const press = pressOf(event)
    if (
      press &&
      (press.moved ||
        Math.abs(event.clientY - press.startY) >= DRAG_THRESHOLD_PX)
    ) {
      if (!press.moved) {
        startDrag(press)
      }
      const onto = sectionAt(sections, event.clientY - press.originY)
      if (onto) {
        press.ontoKey = onto.key
        setDrag({ key: press.key, ontoKey: onto.key })
      }
    }
  })

  const end = useEventCallback((event: PointerEvent) => {
    const press = pressOf(event)
    if (press) {
      const { key, ontoKey } = press
      press.listeners.abort()
      pressRef.current = undefined
      setDrag(undefined)
      // an unmounted pill gets no click to swallow
      swallowClickRef.current = press.moved && press.pill.isConnected
      if (
        event.type === 'pointerup' &&
        ontoKey !== undefined &&
        ontoKey !== key
      ) {
        onMove?.(key, ontoKey)
      }
    }
  })

  return {
    enabled: !!onMove,
    draggingKey: drag?.key,
    dropLineTop: drag && dropLineTop(sections, drag.key, drag.ontoKey),
    handlers: (key: string) =>
      onMove
        ? {
            'data-section-key': key,
            'data-gesture-owner': 'true',
            onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
              if (event.button === 0 && !pressRef.current?.moved) {
                swallowClickRef.current = false
                pressRef.current?.listeners.abort()
                const listeners = new AbortController()
                pressRef.current = {
                  pointerId: event.pointerId,
                  key,
                  pill: event.currentTarget,
                  startY: event.clientY,
                  originY:
                    event.currentTarget.parentElement?.offsetParent?.getBoundingClientRect()
                      .top ?? 0,
                  moved: false,
                  listeners,
                }
                const options = { capture: true, signal: listeners.signal }
                window.addEventListener('pointermove', follow, options)
                window.addEventListener('pointerup', end, options)
                window.addEventListener('pointercancel', end, options)
              }
            },
            onPointerLeave: (event: React.PointerEvent) => {
              const press = pressOf(event)
              if (press && !press.moved) {
                startDrag(press)
              }
            },
            onClickCapture: (event: React.MouseEvent) => {
              if (swallowClickRef.current) {
                swallowClickRef.current = false
                event.stopPropagation()
                event.preventDefault()
              }
            },
          }
        : {},
  }
}
