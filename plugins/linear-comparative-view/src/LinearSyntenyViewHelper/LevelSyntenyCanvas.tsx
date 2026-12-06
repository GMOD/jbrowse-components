import { useRef, useState } from 'react'

import { ContextMenu, ErrorBanner, GpuFallbackButton } from '@jbrowse/core/ui'
import { useCoalescedPointer } from '@jbrowse/core/ui/useCoalescedPointer'
import { openFeatureWidget } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import {
  FileFixButton,
  firstFileFix,
} from '@jbrowse/display-kit/DisplayErrorBar'
import RenderCanvas from '@jbrowse/render-core/RenderCanvas'
import { useRenderingBackend } from '@jbrowse/render-core/useRenderingBackend'
import { observer } from 'mobx-react'

import { SyntenyRendererFactory } from '../LinearSyntenyDisplay/SyntenyRenderer.ts'
import { syntenyWidgetFeature } from '../LinearSyntenyDisplay/syntenyWidgetFeature.ts'
import OffscreenMateOverlay from './OffscreenMateOverlay.tsx'
import OffscreenMateTooltip from './OffscreenMateTooltip.tsx'
import { offscreenMateHit } from './offscreenMateStrip.ts'
import { useWheelScrollZoom } from './useWheelScrollZoom.ts'

import type { LinearSyntenyDisplayModel } from '../LinearSyntenyDisplay/model.ts'
import type { OffscreenMateHover } from './OffscreenMateTooltip.tsx'
import type {
  OffscreenMateHit,
  OffscreenMateStrip,
} from './offscreenMateStrip.ts'
import type { LinearSyntenyViewHelperModel } from './stateModelFactory.ts'
import type React from 'react'

const useStyles = makeStyles()({
  root: {
    position: 'absolute',
    inset: 0,
    background: 'transparent',
    // a horizontal touch drag pans the stack rather than scrolling the page
    touchAction: 'pan-y',
  },
  // between the ribbons and the mate marks in DOM order, so it shades the
  // ribbons and not the strip of marks along the same edge
  shadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    background: 'linear-gradient(to bottom, rgba(0,0,0,0.15), transparent)',
    pointerEvents: 'none',
  },
  canvas: {
    position: 'absolute',
    inset: 0,
    imageRendering: 'auto',
    willChange: 'transform',
    contain: 'strict',
  },
  // positioned, so it paints over the absolutely positioned canvas, which
  // covers a static sibling
  banner: {
    position: 'relative',
  },
})

// Distance (px) a press has to travel before it is a pan rather than a click.
// Tuned to be tolerant of jittery trackpads.
const CLICK_DRAG_THRESHOLD_PX = 5

// MouseEvent.button for the left/primary button
const PRIMARY_BUTTON = 0

interface CanvasPoint {
  x: number
  y: number
  clientX: number
  clientY: number
}

function openSyntenyFeatureWidget(
  display: LinearSyntenyDisplayModel,
  instanceIndex: number,
) {
  const feat = display.getFeature(instanceIndex)
  if (!feat) {
    return
  }
  openFeatureWidget(display, syntenyWidgetFeature(feat), {
    widget: display.featureWidgetType,
  })
}

function markMenuItems(
  model: LinearSyntenyViewHelperModel,
  hit: OffscreenMateHit,
) {
  const panel = hit.side === 'top' ? 'panel below' : 'panel above'
  return [
    {
      label: `Show ${hit.refName} on the ${panel}`,
      onClick: () => {
        model.showOffscreenMateContig(hit)
      },
    },
    {
      label: 'Copy contig name',
      onClick: () => {
        navigator.clipboard.writeText(hit.refName).catch(() => {})
      },
    },
  ]
}

const LevelSyntenyCanvas = observer(function LevelSyntenyCanvas({
  model,
}: {
  model: LinearSyntenyViewHelperModel
}) {
  const { classes } = useStyles()
  // the model already resolves the containing view (and narrows it to the duck),
  // so the component doesn't repeat that walk or its cast
  const { parentView } = model
  const width = parentView.width
  const height = model.height

  // In-flight drag-pan, or undefined when the pointer is not down. `panned`
  // LATCHES the first time the press travels past the threshold and never
  // clears, which is what makes the release's verdict independent of where the
  // pointer ended up: this used to compare the release position against the
  // start, so a pan out and back read as a click and opened the feature widget.
  // Same shape as the genome view's own `usePanZoom`.
  const dragRef = useRef<
    { startX: number; lastX: number; panned: boolean } | undefined
  >(undefined)
  // The mark under the pointer, stamped with the strips it was picked from: the
  // band moving or a refetch landing under a stationary cursor fires no pointer
  // event, and either rebuilds the strips. Local rather than on the model beside
  // `hoveredFeature`, since a mark is not a feature.
  const [hoveredMark, setHoveredMark] = useState<
    (OffscreenMateHover & { strips: OffscreenMateStrip[] }) | undefined
  >(undefined)
  const [markMenu, setMarkMenu] = useState<
    { hit: OffscreenMateHit; clientX: number; clientY: number } | undefined
  >(undefined)
  const strips = model.offscreenMateStrips
  const hover = hoveredMark?.strips === strips ? hoveredMark : undefined
  // One pick per frame: a pick is under 0.1ms on collinear data but ~12.5ms on
  // an all-vs-all PAF (SYNTENY_LOD.md), where a mouse reporting faster
  // than the display would otherwise spend the whole frame budget on hovers
  // nothing draws.
  const { queue: queueHover, cancel: cancelHover } =
    useCoalescedPointer<CanvasPoint>(at => {
      const current = model.offscreenMateStrips
      const mate = offscreenMateHit(current, at.x, at.y)
      setHoveredMark(
        mate && {
          ...mate,
          clientX: at.clientX,
          clientY: at.clientY,
          strips: current,
        },
      )
      // a mark hovered is not a ribbon hovered
      model.setHoveredFeature(
        mate ? undefined : model.pickFeatureAt(at.x, at.y),
      )
    })

  const {
    canvas,
    canvasRef,
    error: gpuError,
    retry,
    canvasKey,
  } = useRenderingBackend(SyntenyRendererFactory, model)

  const { scrollingRef } = useWheelScrollZoom(canvas, parentView)

  // One banner per level so GPU lifecycle errors and per-display fetch errors
  // (e.g. PAF 404) never stack visually. The fetch half is the level's own
  // `displayError` — an on-screen affordance only: the SVG export reads each
  // display's `error` for itself, since a figure has no banner to float and
  // fails outright instead.
  const errors = [gpuError, model.displayError].filter(e => e != null)
  const combinedError = errors.length > 0 ? errors.join('\n') : undefined
  const fileFix = firstFileFix(model.linearSyntenyDisplays)

  // The pointer in canvas coordinates, with the client point it came from: a
  // tooltip is positioned against the viewport, so dropping it here would mean
  // recovering it from the canvas rect a second time.
  function canvasCoords(evt: {
    clientX: number
    clientY: number
  }): CanvasPoint | undefined {
    const rect = canvas?.getBoundingClientRect()
    if (!rect) {
      return undefined
    }
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top,
      clientX: evt.clientX,
      clientY: evt.clientY,
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    if (drag) {
      const dx = drag.lastX - event.clientX
      drag.lastX = event.clientX
      drag.panned ||=
        Math.abs(event.clientX - drag.startX) >= CLICK_DRAG_THRESHOLD_PX
      // per event, since pointer moves already arrive at about frame rate
      parentView.panStack(dx)
      return
    }
    // hovering under a wheel-zoom fights the gesture for the main thread, and
    // the viewport-change reaction on the level has already dropped the hover
    if (scrollingRef.current) {
      return
    }
    const coords = canvasCoords(event)
    if (!coords) {
      return
    }
    queueHover(coords)
  }

  // Only the hover: a drag survives leaving the band (pointer capture follows it
  // out), and ends at whatever pointerup it gets.
  function handlePointerLeave() {
    cancelHover()
    setHoveredMark(undefined)
    model.setHoveredFeature(undefined)
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    // Primary button only. A right-click is pointerdown -> contextmenu ->
    // pointerup at the same position, so arming the drag on it made the release
    // read as a click and open the feature widget behind the context menu.
    if (event.button !== PRIMARY_BUTTON) {
      return
    }
    // A band is ~100px tall, so a horizontal drag routinely leaves through its
    // top or bottom edge. Capture keeps the rest of the gesture addressed here,
    // which is what a pair of window listeners used to buy — and unlike them it
    // needs no unmount cleanup, since the browser releases it with the element.
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      lastX: event.clientX,
      panned: false,
    }
    cancelHover()
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== PRIMARY_BUTTON) {
      return
    }
    const drag = dragRef.current
    dragRef.current = undefined
    if (!drag) {
      return
    }
    if (drag.panned) {
      return
    }
    const coords = canvasCoords(event)
    if (!coords) {
      return
    }
    // The mark strip first, in the few pixels above every ribbon. A mark is not
    // a feature, so it answers with a navigation rather than a selection, and
    // must not fall through to clear the clicked feature on its way.
    const mate = offscreenMateHit(model.offscreenMateStrips, coords.x, coords.y)
    if (mate) {
      model.showOffscreenMateContig(mate)
      return
    }
    // A release outside the band answers no hit (the pick engine rejects a y
    // outside the track), which clears the selection — the same thing a click on
    // empty canvas has always done.
    const hit = model.pickFeatureAt(coords.x, coords.y)
    const display = model.setClickedFeature(hit)
    if (display && hit) {
      openSyntenyFeatureWidget(display, hit.instanceIndex)
    }
  }

  // The browser can take the pointer over mid-gesture (a touch that becomes a
  // page scroll, a system gesture) and then no pointerup arrives, so without
  // this the drag anchor outlives it and every later move still pans.
  function handlePointerCancel() {
    dragRef.current = undefined
  }

  function handleContextMenu(event: React.MouseEvent<HTMLCanvasElement>) {
    // macOS ctrl-click and a touch long-press are primary-button presses that
    // also open this menu, so their release must not read as a click
    dragRef.current = undefined
    const coords = canvasCoords(event)
    if (!coords) {
      return
    }
    // The mark strip first, as in the move and release handlers: the pick
    // engine accepts any y inside the track height, so a right-click on a mark
    // would otherwise open the menu for whatever ribbon runs beneath it.
    const mate = offscreenMateHit(model.offscreenMateStrips, coords.x, coords.y)
    if (mate) {
      event.preventDefault()
      cancelHover()
      setHoveredMark(undefined)
      setMarkMenu({ hit: mate, clientX: event.clientX, clientY: event.clientY })
      return
    }
    const hit = model.pickFeatureAt(coords.x, coords.y)
    if (!hit) {
      return
    }
    const display = model.displayFor(hit.key)
    const feat = display?.getFeature(hit.instanceIndex)
    if (display && feat) {
      // preventDefault only when a menu actually opens, so a right-click on
      // empty canvas between the ribbons falls through to the browser instead
      // of being a dead zone — same rule every other display's handler follows.
      event.preventDefault()
      // clear the hover tooltip so it doesn't stay stuck behind the menu
      model.setHoveredFeature(undefined)
      // ...and outline the ribbon the menu is about, which is what the tooltip
      // was doing until the line above. Without it the menu names no ribbon at
      // all: the picture a synteny view usually shows is a hairball of
      // overlapping bands, the pick engine resolved exactly one of them, and
      // "Move bottom panel to the matching region" gives the user no way to see
      // which. Same fix, same reason, as the alignments display re-boxing the
      // read under its own context menu.
      model.setClickedFeature(hit)
      display.openContextMenu({
        clientX: event.clientX,
        clientY: event.clientY,
        feature: feat,
      })
    }
  }

  return (
    <div className={classes.root} style={{ width, height }}>
      <RenderCanvas
        handle={{ canvasRef, canvasKey }}
        drawn={model.settled}
        phase={model.displayPhase}
        data-testid="synteny_canvas"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onContextMenu={handleContextMenu}
        className={classes.canvas}
        style={{
          width,
          height,
          cursor: model.hoveringFeature || hover ? 'pointer' : 'default',
        }}
      />
      <div className={classes.shadow} />
      <OffscreenMateOverlay model={model} />
      {hover ? (
        <OffscreenMateTooltip
          model={model}
          hover={hover}
          destination={model.offscreenMateDestination(hover)}
        />
      ) : null}
      {markMenu ? (
        <ContextMenu
          anchor={markMenu}
          menuItems={markMenuItems(model, markMenu.hit)}
          onClose={() => {
            setMarkMenu(undefined)
          }}
        />
      ) : null}
      {combinedError ? (
        // One banner stacks the GPU error and every display's fetch error, so
        // Retry has to undo whichever are present: `retry()` re-inits the
        // backend, `reload()` refires each display's fetch autorun. It used to
        // pass `retry` alone, so a PAF 404 with no GPU error rendered a banner
        // with no button and the only way out was reloading the tab.
        <div className={classes.banner}>
          <ErrorBanner
            error={combinedError}
            // gated on `gpuError`, NOT `combinedError` — the latter is a joined
            // string (see above), and the lost-context flag lives on the error
            // object, so the predicate would answer false for every real context
            // loss and the button would never appear. Retry is `retry` alone
            // here: switching backend fixes the GPU half, and a display's fetch
            // error is not its to clear. The file fix is the LGV error bar's.
            extraAction={
              <>
                <GpuFallbackButton error={gpuError} onRetry={retry} />
                {fileFix ? <FileFixButton fileFix={fileFix} /> : null}
              </>
            }
            onReset={() => {
              if (gpuError) {
                retry()
              }
              for (const d of model.linearSyntenyDisplays) {
                if (d.error) {
                  d.reload()
                }
              }
            }}
          />
        </div>
      ) : null}
    </div>
  )
})

export default LevelSyntenyCanvas
