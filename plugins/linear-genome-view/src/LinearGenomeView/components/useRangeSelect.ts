import { useCallback, useState } from 'react'

import { getRelativeX } from '@jbrowse/core/util/getRelativeX'
import { isClaimedPress, isFromPortal } from '@jbrowse/core/util/pressOwner'

import { useWindowDrag } from '../../shared/useWindowDrag.ts'
import { isOnScalebarRefLabel } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type React from 'react'

interface AnchorPosition {
  offsetX: number
  clientX: number
  clientY: number
  isClick: boolean
}

export function useRangeSelect(
  ref: React.RefObject<HTMLDivElement | null>,
  model: LinearGenomeViewModel,
  shiftOnly?: boolean,
) {
  const [startX, setStartX] = useState<number>()
  const [currentX, setCurrentX] = useState<number>()
  const [startedOnRefLabel, setStartedOnRefLabel] = useState(false)

  const [anchorPosition, setAnchorPosition] = useState<AnchorPosition>()
  const [guideX, setGuideX] = useState<number>()
  const mouseDragging = startX !== undefined && anchorPosition === undefined

  const handleClose = useCallback(() => {
    setAnchorPosition(undefined)
    setStartX(undefined)
    setCurrentX(undefined)
    setGuideX(undefined)
  }, [])

  useWindowDrag(ref, mouseDragging ? startX : undefined, {
    onMove: setCurrentX,
    onEnd: ({ startX, endX, isClick, clientX, clientY }) => {
      // drop the hover guide too: nothing else clears it once the label menu closes
      if (isClick && startedOnRefLabel) {
        setStartX(undefined)
        setCurrentX(undefined)
        setGuideX(undefined)
        return
      }
      setAnchorPosition({ offsetX: endX, clientX, clientY, isClick })
      if (isClick) {
        setGuideX(endX)
      } else {
        model.setOffsets(
          model.pxToBp(Math.min(startX, endX)),
          model.pxToBp(Math.max(startX, endX)),
        )
        setGuideX(undefined)
      }
    },
    onCancel: () => {
      setStartX(undefined)
      setCurrentX(undefined)
    },
  })

  function mouseDown(event: React.MouseEvent<HTMLDivElement>) {
    if (
      event.button !== 0 ||
      (shiftOnly
        ? !event.shiftKey || isClaimedPress(event)
        : isFromPortal(event))
    ) {
      return
    }
    if (model.isScalebarRefNameMenuOpen) {
      setGuideX(undefined)
      return
    }

    event.preventDefault()
    event.stopPropagation()
    setAnchorPosition(undefined)
    setStartedOnRefLabel(isOnScalebarRefLabel(event.target))
    const relativeX = getRelativeX(event, ref.current)
    setStartX(relativeX)
    setCurrentX(relativeX)
  }

  function mouseMove(event: React.MouseEvent<HTMLDivElement>) {
    if (anchorPosition?.isClick === false || isFromPortal(event)) {
      return
    }
    const wantsGuide = !mouseDragging && (!shiftOnly || event.shiftKey)
    setGuideX(wantsGuide ? getRelativeX(event, ref.current) : undefined)
  }

  function mouseOut() {
    if (!anchorPosition?.isClick) {
      setGuideX(undefined)
    }
  }

  const isClick = anchorPosition?.isClick

  let rubberband:
    | undefined
    | {
        leftBpOffset: ReturnType<LinearGenomeViewModel['pxToBp']>
        rightBpOffset: ReturnType<LinearGenomeViewModel['pxToBp']>
        numOfBpSelected: number
        width: number
        left: number
      }
  if (startX !== undefined) {
    const right = anchorPosition ? anchorPosition.offsetX : (currentX ?? startX)
    const left = Math.min(right, startX)
    const width = Math.abs(right - startX)
    rubberband = {
      leftBpOffset: model.pxToBp(left),
      rightBpOffset: model.pxToBp(left + width),
      numOfBpSelected: Math.ceil(width * model.bpPerPx),
      width,
      left,
    }
  }

  return {
    isClick,
    guideX,
    mouseDown,
    mouseMove,
    mouseOut,
    handleClose,
    anchorPosition,
    rubberband,
  }
}
