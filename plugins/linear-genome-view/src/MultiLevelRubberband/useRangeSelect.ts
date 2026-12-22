import { useCallback, useState } from 'react'

import { getRelativeX } from '@jbrowse/core/util/getRelativeX'
import { transaction } from 'mobx'

import { useWindowDrag } from '../shared/useWindowDrag.ts'

import type { MultiLevelRubberbandModel } from './types.ts'
import type React from 'react'

interface AnchorPosition {
  offsetX: number
  clientX: number
  clientY: number
  isClick: boolean
}

export function useRangeSelect(
  ref: React.RefObject<HTMLDivElement | null>,
  model: MultiLevelRubberbandModel,
) {
  const [startX, setStartX] = useState<number>()
  const [currentX, setCurrentX] = useState(0)
  const [anchorPosition, setAnchorPosition] = useState<AnchorPosition>()
  const [guideX, setGuideX] = useState<number>()
  const mouseDragging = startX !== undefined && anchorPosition === undefined
  // `pxToBp` throws on a view with no regions, such as a row whose loc failed
  const views = model.views.filter(v => v.hasDisplayedRegions)

  const clearOffsets = useCallback(() => {
    transaction(() => {
      for (const view of model.views) {
        view.setOffsets(undefined, undefined)
      }
    })
  }, [model])

  // the menu dismisses before the row's callback, so rows must capture offsets when built
  const handleClose = useCallback(() => {
    setAnchorPosition(undefined)
    setStartX(undefined)
    setCurrentX(0)
    setGuideX(undefined)
    clearOffsets()
  }, [clearOffsets])

  useWindowDrag(ref, mouseDragging ? startX : undefined, {
    onMove: setCurrentX,
    onEnd: ({ startX, endX, isClick, clientX, clientY }) => {
      setAnchorPosition({ offsetX: endX, clientX, clientY, isClick })
      if (isClick) {
        setGuideX(endX)
        return
      }
      const leftPx = Math.min(startX, endX)
      const rightPx = Math.max(startX, endX)
      transaction(() => {
        for (const view of views) {
          view.setOffsets(view.pxToBp(leftPx), view.pxToBp(rightPx))
        }
      })
      setGuideX(undefined)
    },
    onCancel: handleClose,
  })

  function mouseDown(event: React.MouseEvent<HTMLDivElement>) {
    if (event.button === 0) {
      event.preventDefault()
      event.stopPropagation()
      setAnchorPosition(undefined)
      // leaving the guide set stops the selection span rendering
      setGuideX(undefined)
      const relativeX = getRelativeX(event, ref.current)
      setStartX(relativeX)
      setCurrentX(relativeX)
    }
  }

  function mouseMove(event: React.MouseEvent<HTMLDivElement>) {
    if (anchorPosition || mouseDragging) {
      return
    }
    setGuideX(getRelativeX(event, ref.current))
  }

  function mouseOut() {
    // the menu's items act on the committed offsets, so leave them once it is up
    if (!anchorPosition && !mouseDragging) {
      setGuideX(undefined)
      clearOffsets()
    }
  }

  const isClick = anchorPosition?.isClick
  const rubberbandOn = startX !== undefined && !isClick
  const right = anchorPosition?.offsetX ?? currentX
  const left = rubberbandOn ? Math.min(right, startX) : 0
  const width = rubberbandOn ? Math.abs(right - startX) : 0
  const selecting = rubberbandOn ? views : []

  return {
    isClick,
    rubberbandOn,
    guideX,
    guideBpOffset: guideX === undefined ? [] : views.map(v => v.pxToBp(guideX)),
    anchorPosition,
    left,
    width,
    leftBpOffset: selecting.map(v => v.pxToBp(left)),
    rightBpOffset: selecting.map(v => v.pxToBp(left + width)),
    numOfBpSelected: selecting.map(v => Math.ceil(width * v.bpPerPx)),
    mouseDown,
    mouseMove,
    mouseOut,
    handleClose,
  }
}
