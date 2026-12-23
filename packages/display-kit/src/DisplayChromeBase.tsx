import { Fragment, useEffect, useState } from 'react'

// deep subpath, never the `@jbrowse/core/ui` barrel: this file is the
// toolkit-free half of the chrome and the barrel pulls in MUI
import {
  ClearTrackedPointerProvider,
  useMouseTracking,
} from '@jbrowse/core/ui/useMouseTracking'
import {
  BottomRightCornerContext,
  TrackOverlayPortal,
} from '@jbrowse/display-ui'
import { useRenderingBackend } from '@jbrowse/render-core/useRenderingBackend'
import { observer } from 'mobx-react'

import ChromeHighlight from './ChromeHighlight.tsx'
import ChromeLegend from './ChromeLegend.tsx'
import ChromeYAxis, { ChromeAxisGrid } from './ChromeYAxis.tsx'
import ReplacedDisplay from './ReplacedDisplay.tsx'
import { isAxisHost } from './axisHost.ts'
import {
  BackgroundProgressSlot,
  ErrorBarSlot,
  LoadingSlot,
  RenderErrorSlot,
  TooLargeSlot,
} from './chromeOverlaySlots.tsx'
import { isHighlightHost } from './highlightHost.ts'
import { isLegendHost } from './legendHost.ts'
import { useAnimationFrames } from './useAnimationFrames.ts'

import type {
  ErrorSource,
  StatusSource,
  TooLargeSource,
} from './chromeOverlaySlots.tsx'
import type { AnimationHost } from './useAnimationFrames.ts'
import type {
  MouseState,
  MouseTracker,
} from '@jbrowse/core/ui/useMouseTracking'
import type { DisplayChromeOverlays } from '@jbrowse/display-ui'
import type { DisplayPhase } from '@jbrowse/render-core/displayPhase'
import type { RenderingBackend } from '@jbrowse/render-core/renderingBackendBase'
import type { RenderLifecycleModel } from '@jbrowse/render-core/useRenderingBackend'
import type { ComponentPropsWithRef, MouseEventHandler, ReactNode } from 'react'

// What the chrome reads itself, plus what its overlay slots read, composed from
// the slots' own source types so the two cannot drift. `renderError` and
// `setRenderError` are `RenderLifecycleModel`'s, intersected in below.
export type ChromeModel = {
  displayPhase: DisplayPhase
  // `painted`, never the raw `canvasDrawn`: a display showing a static
  // placeholder instead of a canvas has finished, and `canvasDrawn` can never
  // say so. See `RenderLifecycleMixin.painted`.
  painted: boolean
  // The raw flag, for the one question `painted` does not answer: whether
  // there are pixels up, stale ones included.
  canvasDrawn?: boolean
  // Whether a display with a tree sidebar has its dendrogram positioned,
  // published as `data-clustered`. A boolean and not the tree, which is rebuilt
  // on every frame of a sidebar resize.
  clustered?: boolean
  configuration: { displayId: string }
  height: number
} & AnimationHost &
  ErrorSource &
  TooLargeSource &
  StatusSource

export interface CanvasHandle {
  canvasRef: (node: HTMLCanvasElement | null) => void
  canvas: HTMLCanvasElement | null
  /**
   * The container-relative pointer position, published rather than held. Read
   * it with `useMouseState(mouseTracker)` in the body, in the smallest
   * component that draws the cursor-following thing.
   */
  mouseTracker: MouseTracker
}

type ChromeDivProps = Omit<ComponentPropsWithRef<'div'>, 'children'>

/**
 * Any other div prop (`className`, `ref`, `style`, handlers) lands on the
 * container only in the overlay phases. `renderError` and `tooLarge` replace
 * the container with their own root, so in those two phases every div prop is
 * absent; hover state clears through `onPointerPosition(undefined)`.
 */
export type DisplayChromeBaseProps<B> = {
  model: ChromeModel & RenderLifecycleModel<B>
  factory: (canvas: HTMLCanvasElement) => Promise<B>
  children: (handle: CanvasHandle) => ReactNode
  /**
   * The display type's `data-testid`, the base name only and never mutated.
   * Readiness is `data-display-drawn` / `data-display-phase` (ADR-065);
   * `displayPainted(base)` from `@jbrowse/capture` composes the two.
   */
  testid: string
  overlays: DisplayChromeOverlays
  /**
   * Called with each measured pointer position (and `undefined` on leave), for
   * a display that hit-tests as the cursor moves. It runs off the same
   * measurement the tracker publishes, so a display's hit and its guides come
   * from one rect in one frame.
   */
  onPointerPosition?: (state?: MouseState) => void
} & ChromeDivProps

/**
 * A pointer event that asks "what is under this pixel": anything but the
 * enter/leave pairs, which keep firing from a portalled overlay because
 * leaving the page from one is how a display learns to clear its hover.
 */
function asksWhereThePointerIs(key: string) {
  return (
    /^on(Mouse|Pointer|Aux|Click|ContextMenu|DoubleClick|Wheel)/.test(key) &&
    !/(Enter|Leave)$/.test(key)
  )
}

/**
 * The caller's pointer handlers, rebound to fire only for pointers over the
 * chrome. React events bubble through the component tree, not the DOM, so a
 * context menu, legend or track control portalled elsewhere still delivers its
 * pointer events here as though they had happened on the canvas. A portalled
 * target is not inside this element, which is how the DOM tells them apart.
 */
function overChrome(props: ChromeDivProps): ChromeDivProps {
  return Object.fromEntries(
    Object.entries(props).map(([key, value]) => {
      if (!asksWhereThePointerIs(key) || typeof value !== 'function') {
        return [key, value]
      }
      const handler = value as MouseEventHandler<HTMLDivElement>
      return [
        key,
        (event: React.MouseEvent<HTMLDivElement>) => {
          if (event.currentTarget.contains(event.target as Node)) {
            handler(event)
          }
        },
      ]
    }),
  )
}

/**
 * The render lifecycle and status chrome of every LGV display. It owns the
 * backend hook (`useRenderingBackend`) and branches on `model.displayPhase`,
 * whose precedence lives in `computeDisplayPhase`, so a display cannot paint a
 * canvas while skipping a terminal state. What the states look like comes in
 * through `overlays`, which keeps this file free of any UI toolkit;
 * `DisplayChrome` binds the Material set.
 *
 * A display written straight over this one gets no right-click menu and no
 * config-problem notice, which `DisplayChrome` adds. Render
 * `ConfigProblemsCorner` and, for an `isContextMenuHost` model,
 * `DisplayContextMenu` inside the body, as `DisplayChrome` does.
 *
 * The body is a render prop so callers mount the canvas where it belongs. It
 * runs during this component's render, so an observable read written inline in
 * it re-renders the whole chrome: put only components in it.
 */
const DisplayChromeBase = observer(function DisplayChromeBase<
  B extends RenderingBackend,
>({
  model,
  factory,
  children,
  overlays,
  testid,
  style,
  onPointerPosition,
  onMouseMove,
  onMouseLeave,
  ...divProps
}: DisplayChromeBaseProps<B>) {
  const { RenderError, TooLarge, ErrorBar, Loading, BackgroundProgress } =
    overlays
  const { canvas, canvasRef, retry, canvasKey } = useRenderingBackend(
    factory,
    model,
  )
  const { mouseTracker, handleMouseMove, handleMouseLeave } =
    useMouseTracking(onPointerPosition)
  // element state rather than a ref, so `BottomRightIndicators` re-renders
  // once the corner mounts
  const [cornerEl, setCornerEl] = useState<HTMLDivElement | null>(null)
  const phase = model.displayPhase
  // `mouseleave` cannot fire on an element unmounted under the cursor, so a
  // replacing phase would leave the tracker publishing the position the
  // pointer had when the banner went up, and the body would draw a crosshair
  // there on its first render after Force load or Retry.
  const containerMounted = phase !== 'renderError' && phase !== 'tooLarge'
  useEffect(() => {
    if (!containerMounted) {
      handleMouseLeave()
    }
  }, [containerMounted, handleMouseLeave])
  useAnimationFrames(model)
  if (phase === 'renderError') {
    return (
      <ReplacedDisplay model={model} phase={phase}>
        <RenderErrorSlot
          model={model}
          RenderError={RenderError}
          onRetry={retry}
        />
      </ReplacedDisplay>
    )
  }
  if (phase === 'tooLarge') {
    return (
      <ReplacedDisplay model={model} phase={phase}>
        <TooLargeSlot model={model} TooLarge={TooLarge} />
      </ReplacedDisplay>
    )
  }
  const drawn = model.painted
  return (
    <div
      {...overChrome(divProps)}
      // Composed with the caller's, and outside `overChrome`: a move over a
      // portalled overlay is the only event that says the pointer left the
      // canvas for one, since React fires no `mouseleave` for a React child.
      onMouseMove={event => {
        if (event.currentTarget.contains(event.target as Node)) {
          handleMouseMove(event)
          onMouseMove?.(event)
        } else {
          handleMouseLeave()
        }
      }}
      onMouseLeave={event => {
        handleMouseLeave()
        onMouseLeave?.(event)
      }}
      // The chrome owns the box: the overlays, guides and the display's own
      // content are all absolutely positioned, so without the height the
      // container collapses and takes no pointer events.
      style={{ position: 'relative', height: model.height, ...style }}
      data-testid={testid}
      data-display-id={model.configuration.displayId}
      // first paint, true even while the fetch is still running
      data-display-drawn={drawn}
      // finished: every value but `loading`
      data-display-phase={phase}
      // A figure that clusters with the sidebar hidden has no other DOM
      // evidence the run finished, so the capture gates wait on this.
      data-clustered={
        'clustered' in model ? String(!!model.clustered) : undefined
      }
      // The capture waits hold until no display reads `true`, so a figure is
      // never taken between a morph's two pictures. Not merged with
      // `data-clustered` into one "settled" attribute: this is an absence wait
      // and that a positive one, so merged, "not requested" and "pending"
      // would read the same.
      data-display-animating={
        'animating' in model ? String(!!model.animating) : undefined
      }
    >
      <BottomRightCornerContext value={cornerEl}>
        {/* `ContextMenu` calls this on close: a menu portalled to the body
            takes the hover chain with it, so the container never gets the
            `mouseleave` that would drop the tracked pointer. */}
        <ClearTrackedPointerProvider value={handleMouseLeave}>
          {/* Keyed so a backend re-init always gets a canvas element that
              never held a context: a canvas's context kind is permanent, and
              a device loss can land the HAL ladder on a different rung. */}
          <Fragment key={canvasKey}>
            {children({ canvasRef, canvas, mouseTracker })}
          </Fragment>
        </ClearTrackedPointerProvider>
      </BottomRightCornerContext>
      {/* Detected structurally, so a display gets each guide by answering its
          host members. Outside the canvas key, like the overlays below:
          remounting the loading scrim would reset its anti-flash timer. */}
      {isHighlightHost(model) ? <ChromeHighlight model={model} /> : null}
      {isAxisHost(model) ? (
        <>
          <ChromeAxisGrid model={model} />
          <ChromeYAxis model={model} />
        </>
      ) : null}
      {/* In the TrackContainer's overlay layer rather than inline, where the
          LGV's inter-region masks would stripe them (ADR-058). One portal for
          the group, so every overlay set inherits it. */}
      <TrackOverlayPortal>
        {phase === 'error' ? (
          <ErrorBarSlot model={model} ErrorBar={ErrorBar} />
        ) : null}
        <LoadingSlot
          model={model}
          Loading={Loading}
          visible={phase === 'loading' || phase === 'canceled'}
          // nothing on screen, so nothing for the indicator to flash over; data
          // drawn under the previous settings is on screen and not `painted`
          immediate={!drawn && !model.canvasDrawn}
        />
        {/* The bottom-right corner, shared by the status chip and the
            display's own control row, which portals in through the context
            above (bottomRightCorner.ts). No `z-index`, so it creates no
            stacking context and its two members keep competing in the overlay
            layer on their own values. */}
        <div
          ref={setCornerEl}
          style={{
            position: 'absolute',
            bottom: 2,
            right: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 4,
            pointerEvents: 'none',
          }}
        >
          {/* Bare, with no wrapper: a wrapper would stay a zero-height flex
              item and spend the `gap`, lifting the control row 4px. */}
          <BackgroundProgressSlot
            model={model}
            BackgroundProgress={BackgroundProgress}
            visible={phase === 'ready'}
          />
        </div>
      </TrackOverlayPortal>
      {/* Not over an error bar, whose buttons sit in the key's corner */}
      {isLegendHost(model) && phase !== 'error' ? (
        <ChromeLegend model={model} />
      ) : null}
    </div>
  )
})

export default DisplayChromeBase
