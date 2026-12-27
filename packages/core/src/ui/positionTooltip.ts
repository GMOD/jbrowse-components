export type TooltipPlacement =
  | 'top'
  | 'top-start'
  | 'top-end'
  | 'right'
  | 'right-start'
  | 'right-end'
  | 'bottom'
  | 'bottom-start'
  | 'bottom-end'
  | 'left'
  | 'left-start'
  | 'left-end'

const VIEWPORT_PADDING_PX = 8

// Where the box starts on the axis the placement names. The gap is part of each
// candidate, so it stays a gap after a flip, which happens only when the other
// side overflows the viewport by less.
function besideReference(
  before: boolean,
  start: number,
  end: number,
  size: number,
  gap: number,
  viewport: number,
) {
  const beforeStart = start - gap - size
  const afterStart = end + gap
  const beforeOverflow = Math.max(0, -beforeStart)
  const afterOverflow = Math.max(0, afterStart + size - viewport)
  const flip = before
    ? afterOverflow < beforeOverflow
    : beforeOverflow < afterOverflow
  return before === flip ? afterStart : beforeStart
}

// Where the box starts on the other axis, kept inside the viewport. A box too
// big to fit keeps its start visible.
function alongReference(
  align: string | undefined,
  start: number,
  end: number,
  size: number,
  viewport: number,
) {
  const aligned =
    align === 'start'
      ? start
      : align === 'end'
        ? end - size
        : (start + end - size) / 2
  return Math.max(
    VIEWPORT_PADDING_PX,
    Math.min(aligned, viewport - size - VIEWPORT_PADDING_PX),
  )
}

/**
 * Moves `tip`, a `position: fixed` box at the viewport's origin, beside
 * `reference`: an element's rect, or a point, which has no size. Writes the
 * transform itself, so following a pointer renders nothing.
 */
export function positionTooltip(
  tip: HTMLElement,
  reference: { x: number; y: number; width?: number; height?: number },
  placement: TooltipPlacement,
  gap: number,
) {
  const { width, height } = tip.getBoundingClientRect()
  // What is on screen: the visual viewport where a pinch zoom has made it
  // smaller than the layout one, and either way without the scrollbars that
  // `window.innerWidth` counts
  const visual = window.visualViewport
  const originX = visual?.offsetLeft ?? 0
  const originY = visual?.offsetTop ?? 0
  const viewWidth = visual?.width ?? document.documentElement.clientWidth
  const viewHeight = visual?.height ?? document.documentElement.clientHeight
  const left = reference.x - originX
  const top = reference.y - originY
  const right = left + (reference.width ?? 0)
  const bottom = top + (reference.height ?? 0)
  const [side, align] = placement.split('-')
  const before = side === 'top' || side === 'left'
  const vertical = side === 'top' || side === 'bottom'

  const x =
    originX +
    (vertical
      ? alongReference(align, left, right, width, viewWidth)
      : besideReference(before, left, right, width, gap, viewWidth))
  const y =
    originY +
    (vertical
      ? besideReference(before, top, bottom, height, gap, viewHeight)
      : alongReference(align, top, bottom, height, viewHeight))
  // whole pixels keep the text sharp
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}
