import { useLayoutEffect, useRef } from 'react'

import { observer } from 'mobx-react'
import { createPortal } from 'react-dom'

import { useStyleTheme } from './PaletteContext.tsx'
import { UnreachableContext } from './UnreachableContext.ts'
import { alpha, grey } from './palette.ts'
import { positionTooltip } from './positionTooltip.ts'
import { TOOLTIP_Z_INDEX } from './zIndexes.ts'

import type { TooltipPlacement } from './positionTooltip.ts'

export type { TooltipPlacement } from './positionTooltip.ts'

// The hover tooltip every display shares, following the pointer
// (`clientPoint`) or hanging off a hovered control (`anchor`). Styled from the
// palette with inline styles, not a MUI-themed `makeStyles`, so a host using
// `plainChromeOverlays` renders no Material UI. Dark in both modes; the font
// is inherited from where it is portaled, the size stated.
//
// `overflowWrap: 'anywhere'`, inherited by everything inside, keeps an
// unspaced token (an ID list, a scaffold name, a sequence) inside `maxWidth`
// even in a table cell, caption or flex item, which size from min-content that
// `break-word` leaves untouched. A label column marks itself `nowrap` so it
// keeps whole words while the value beside it breaks.
const tooltipBaseStyle = {
  position: 'fixed',
  left: 0,
  top: 0,
  pointerEvents: 'none',
  borderRadius: 4,
  fontFamily: 'inherit',
  fontSize: 12,
  padding: '4px 8px',
  lineHeight: 1.4,
  maxWidth: 300,
  overflowWrap: 'anywhere',
} as const

// Callers pass the true client point; never nudge it, since a nudged point moves
// toward the cursor when the tooltip flips to the other side.
const CURSOR_GAP_PX = 15

// Where the pointer last was, app-wide. A hover tooltip mounts because the
// pointer already arrived, so one without `clientPoint` has no event left to
// open at.
let lastPointerPoint: { x: number; y: number } | undefined

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointermove',
    event => {
      lastPointerPoint = { x: event.clientX, y: event.clientY }
    },
    { passive: true, capture: true },
  )
}

const ANCHOR_GAP_PX = 6

// Before the browser paints, so an unplaced box is never seen at the viewport's
// origin. Only a tooltip following a pointer that has not moved yet has nowhere
// to go, and it stays hidden until the pointer does.
function placeTooltip(
  tip: HTMLElement | null,
  placement: TooltipPlacement,
  anchor?: HTMLElement,
  clientPoint?: { x: number; y: number },
) {
  const reference =
    anchor?.getBoundingClientRect() ?? clientPoint ?? lastPointerPoint
  if (tip) {
    if (reference) {
      positionTooltip(
        tip,
        reference,
        placement,
        anchor ? ANCHOR_GAP_PX : CURSOR_GAP_PX,
      )
    }
    tip.style.visibility = reference ? '' : 'hidden'
  }
}

const BaseTooltip = observer(function BaseTooltip({
  clientPoint,
  anchor,
  id,
  children,
  placement = anchor ? 'top' : 'right',
}: {
  placement?: TooltipPlacement
  /** Follow the pointer. The cursor-anchored mode, and the older of the two. */
  clientPoint?: { x: number; y: number }
  /**
   * Hang off an element instead — what a control's hover label wants, where
   * following the cursor across a button reads as a stray box. Mutually
   * exclusive with `clientPoint`; `@jbrowse/display-ui`'s `useTooltip` is what
   * drives this arm.
   */
  anchor?: HTMLElement
  /** For a trigger pointing at this with `aria-describedby`. */
  id?: string
  children: React.ReactNode
}) {
  // The style theme is read for two things and neither is a Material import:
  // the colors below, and the portal container a shadow-DOM embed configures
  // through `MuiPopper.defaultProps.container` — the same slot every other
  // portaled thing in JBrowse honours, lifted onto the style theme by
  // `resolveStyleTheme` so reading it here costs no UI toolkit.
  const { palette, portalContainer } = useStyleTheme()
  const tipRef = useRef<HTMLDivElement>(null)

  // every render, since new content changes the size being placed
  useLayoutEffect(() => {
    placeTooltip(tipRef.current, placement, anchor, clientPoint)
  })

  // A caller that names a point renders on every move already, so only a tooltip
  // without one listens. The module's own listener has recorded the point by
  // the time this one runs.
  const following = !anchor && clientPoint === undefined
  useLayoutEffect(() => {
    if (!following) {
      return undefined
    }
    const onMove = () => {
      placeTooltip(tipRef.current, placement)
    }
    window.addEventListener('pointermove', onMove, {
      passive: true,
      capture: true,
    })
    return () => {
      window.removeEventListener('pointermove', onMove, true)
    }
  }, [following, placement])

  useLayoutEffect(() => {
    const tip = tipRef.current
    if (!anchor || !tip) {
      return undefined
    }
    const reposition = () => {
      placeTooltip(tipRef.current, placement, anchor)
    }
    const controller = new AbortController()
    const options = {
      passive: true,
      capture: true,
      signal: controller.signal,
    }
    window.addEventListener('scroll', reposition, options)
    window.addEventListener('resize', reposition, options)
    // a scroll inside a shadow tree does not reach the window
    const root = anchor.getRootNode()
    if (root instanceof ShadowRoot) {
      root.addEventListener('scroll', reposition, options)
    }
    const contentResize = new ResizeObserver(reposition)
    contentResize.observe(tip)
    return () => {
      controller.abort()
      contentResize.disconnect()
    }
  }, [anchor, placement])

  // `document.body` is the default, which is what MUI's `Portal` did. Resolved
  // at render rather than in an effect: a tooltip only ever mounts in response
  // to a pointer, so there is no first paint to be wrong about and no
  // hydration pass to mismatch — but the `document` guard stays, because this
  // module is reachable from a server render even when this component is not.
  const target =
    (typeof portalContainer === 'function'
      ? portalContainer()
      : portalContainer) ??
    (typeof document === 'undefined' ? undefined : document.body)
  if (!target) {
    return null
  }

  return createPortal(
    <div
      id={id}
      ref={tipRef}
      role="tooltip"
      style={{
        ...tooltipBaseStyle,
        backgroundColor: alpha(grey[700], 0.9),
        color: palette.common.white,
        zIndex: TOOLTIP_Z_INDEX,
      }}
    >
      <UnreachableContext value>{children}</UnreachableContext>
    </div>,
    target,
  )
})

export default BaseTooltip
