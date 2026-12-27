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
  // excludes the scrollbars, unlike `window.innerWidth`
  const { clientWidth, clientHeight } = document.documentElement
  const { x: left, y: top } = reference
  const right = left + (reference.width ?? 0)
  const bottom = top + (reference.height ?? 0)
  const [side, align] = placement.split('-')
  const before = side === 'top' || side === 'left'
  const vertical = side === 'top' || side === 'bottom'

  const x = vertical
    ? alongReference(align, left, right, width, clientWidth)
    : besideReference(before, left, right, width, gap, clientWidth)
  const y = vertical
    ? besideReference(before, top, bottom, height, gap, clientHeight)
    : alongReference(align, top, bottom, height, clientHeight)
  // whole pixels keep the text sharp
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}
