import { useCallback, useEffect, useRef, useState } from 'react'

import { isAlive, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import {
  createGpuContextLostError,
  createGpuDeviceLostError,
} from './gpuContextLostError.ts'
import { onDeviceLost } from './gpuDevice.ts'
import { RecoveryBudget } from './recoveryBudget.ts'
import { useTabVisibilityRerender } from './useTabVisibilityRerender.ts'

import type { RefObject } from 'react'

// Auto-recovery from WebGL context loss. The browser force-loses the oldest
// context when too many are live (and may never fire `webglcontextrestored`),
// which strands the display on the GPU error overlay. We re-init a FEW times on
// an exponential backoff so it comes back once GPU capacity frees — then stop
// and leave the manual Retry button, deliberately leaning on manual recovery
// rather than risk thrashing the page with endless re-inits. The budget is
// `RecoveryBudget`, which is windowed: a context that keeps flapping climbs to
// the cap and stops, but two losses far enough apart to not be a flap each get
// their own recovery. It resets outright only on a genuine browser restore or a
// manual retry (never on a bare re-acquire — every flap contains one).
const CONTEXT_RECOVER_BASE_MS = 1000

// A lost context reports itself because nothing else will: calls on it are
// silent no-ops, and it can't be re-acquired on its element (see `canvasKey`
// below, which is what gets every consumer a fresh element).
//
// The report waits out a grace window first — a race against
// `webglcontextrestored`, which lands within a frame or two for the recoverable
// causes (GPU crash, driver reset) and needs no banner at all. Nothing is
// aborted when the window expires, so this is not a readiness cap.
export const CONTEXT_LOST_REPORT_GRACE_MS = 400

const FACTORY_CHURN_MS = 1000

/**
 * How far past its scroll port a canvas keeps its GPU targets, as a fraction of
 * the port on each edge.
 *
 * A band, where `useViewVisibility`'s hard window deliberately has none, and the
 * reason that file gives does not reach here. There the band roughly doubles
 * live WebGL2 contexts against a hard ceiling of 16, so it costs a resource the
 * page runs out of; here it costs bytes, and bytes have no cliff. What the band
 * buys is the frame: intersection callbacks are delivered after the frame that
 * moved the canvas has painted, so a hard edge shows one blank frame on the way
 * back in. Repainting a quarter of a port early puts the redraw several frames
 * ahead of the pixels at any ordinary scroll speed.
 */
export const OFFSCREEN_RELEASE_BAND = '25%'

/**
 * The nearest ancestor that scrolls `el`, which is what the observer has to be
 * rooted at. Rooting at the viewport would make {@link OFFSCREEN_RELEASE_BAND}
 * inert: an observer clips the target against every scrolling ancestor before
 * it intersects the root box the margin expands, and JBrowse's views scroll
 * inside a container in all three hosts (the classic stack, a workspace panel,
 * a bounded embed). Null where nothing above it scrolls, which is the page-
 * scrolling embed, and there the viewport root takes the margin directly.
 */
function scrollPortOf(el: HTMLElement) {
  let node = el.parentElement
  while (node) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return node
    }
    node = node.parentElement
  }
  return null
}

export {
  createGpuContextLostError,
  createGpuDeviceLostError,
  createGpuSurfaceLostError,
  isGpuContextLostError,
} from './gpuContextLostError.ts'

/**
 * The display's recovery budget, created on first read. Reached through the ref
 * at every use site rather than unwrapped once in the hook body: the unwrapped
 * value is a fresh binding each render, so an effect closing over it has to
 * name it as a dependency, and then the effect re-subscribes on every render.
 * The ref itself is stable and needs no dependency.
 */
function budgetOf(ref: RefObject<RecoveryBudget | null>) {
  return (ref.current ??= new RecoveryBudget())
}

function nodeAlive(model: unknown) {
  if (isStateTreeNode(model)) {
    return isAlive(model)
  }
  return true
}

/**
 * Duck-typed shape of an MST display model that owns a GPU backend
 * lifecycle via `RenderLifecycleMixin`. Plugins pass their own
 * model; the hook only touches these actions/fields.
 */
export interface RenderLifecycleModel<RenderingBackendType> {
  startRenderingBackend: (backend: RenderingBackendType) => void
  stopRenderingBackend: () => void
  renderNow: () => void
  renderError: unknown
  setRenderError: (error: unknown) => void
  setOffScreen: (offScreen: boolean) => void
}

let warnedUnstableFactory = false

/**
 * Drives the GPU/Canvas2D backend lifecycle for a display: canvas
 * initialization, context-loss / device-loss recovery, page-navigation
 * cleanup, and retry — wiring each event directly to the model's
 * `RenderLifecycleMixin` actions so the model (not React-local hook state)
 * owns every terminal state.
 *
 * The returned `canvasRef` is a callback ref — assign it directly to a
 * `<canvas ref={canvasRef} />`. React invokes it with the DOM node on mount
 * and with `null` on unmount, so the initialization effect re-runs when the
 * underlying canvas element is actually replaced (e.g. after regionTooLarge
 * unmounts then remounts the canvas).
 *
 * Lifecycle:
 *   1. Canvas mounts → init effect calls `factory(canvas)`; on success
 *      `setRenderError(undefined)` + `startRenderingBackend(backend)`, on
 *      failure `setRenderError(error)`.
 *   2. WebGL context loss → the browser gets one grace window to fire
 *      `webglcontextrestored` (which bumps `contextVersion` → rebuild, no
 *      `renderError`; the phase reads `loading` until the rebuilt backend's
 *      first frame); if it doesn't, the loss is reported as `renderError`
 *      (`createGpuContextLostError`), which unmounts the canvas and so is what
 *      makes a fresh context obtainable at all. Bounded auto-recovery then
 *      clears it. WebGPU device loss bumps `contextVersion` directly.
 *   3. `retry()` clears `renderError` + bumps `contextVersion` so the next
 *      mount reinitializes.
 *
 * Page navigation fires `pagehide` on every mounted component, disposing its
 * backend AND clearing `model.currentRenderingBackend` (so the render/upload
 * autoruns no-op); React unmount disposes via the effect cleanup. A bfcache
 * restore fires `pageshow` with `persisted`, which rebuilds the backend for the
 * still-mounted canvas. No global tracking.
 *
 * The model argument is duck-typed to the slot mixin's contract — the listed
 * actions/fields are all the hook touches.
 *
 * **`factory` must be referentially stable** — a module-level constant, or one
 * memoized on what it builds from, as the mark displays memoize theirs on their
 * mark list. It is a dependency of the init effect, so an inline
 * `canvas => new MyBackend(canvas)` rebuilds the backend on every render:
 * dispose, async re-create, `startRenderingBackend`, forever. Nothing throws and
 * nothing logs — the display just paints from a backend a render behind, and the
 * GPU churn shows up only in a profile, beside one development warning. A
 * memoized factory that does change, as a mark list does when a mark's type
 * is edited, re-initializes on a fresh canvas element, as a new model does.
 */
export function useRenderingBackend<
  RenderingBackendType extends {
    dispose(): void
    // Required, and the requirement is the point: the GPU base forwards to the
    // HAL's OOM reporter and the Canvas2D base no-ops, so a backend gets this
    // by extending one of them. It was optional while dotplot and synteny
    // implemented their interfaces standalone — and those two, the ones that
    // allocate the largest buffers in the app, were exactly the ones whose
    // over-limit allocations reached no one. `?.` here reads as tolerance and
    // spends as silence.
    setErrorHandler: (handler: (error: Error) => void) => void
  },
>(
  factory: (canvas: HTMLCanvasElement) => Promise<RenderingBackendType>,
  model: RenderLifecycleModel<RenderingBackendType>,
) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [contextVersion, setContextVersion] = useState(0)
  const rendererRef = useRef<RenderingBackendType | null>(null)

  // Set true the moment a `webglcontextlost` fires; gates auto-recovery so only
  // a genuine context loss triggers it (not a config/render-logic error). The
  // canvas often unmounts behind the error overlay before recovery runs, so
  // recovery is driven by `renderError` (always observed) + this sticky flag,
  // not by the canvas-bound listener.
  const contextLostRef = useRef(false)
  // One budget across both loss families, not one each: a display renders on a
  // single HAL rung at a time, and sharing it stops a display that flaps
  // between the two from spending a fresh allowance on each.
  const budgetRef = useRef<RecoveryBudget | null>(null)
  const recoverTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )
  // Pending "the browser didn't restore it" report; see
  // CONTEXT_LOST_REPORT_GRACE_MS. Separate from recoverTimerRef because the two
  // are different phases: this one sets renderError, that one clears it.
  const lossReportTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )

  // The element the component is showing RIGHT NOW, written in the commit phase
  // by the ref callback — ahead of the passive effects, which is what makes it
  // able to answer a question `canvas` cannot. See the init effect.
  const currentCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const canvasRef = useCallback((node: HTMLCanvasElement | null) => {
    currentCanvasRef.current = node
    setCanvas(node)
  }, [])

  // A DIFFERENT model on the same component is a re-init, so it needs the fresh
  // canvas element every other re-init gets, plus a clean recovery history —
  // inheriting the old display's spent budget would leave the new one unable
  // to recover at all.
  //
  // Re-initializing on the element it was already using is a `dispose()` — which
  // unconfigures the canvas's WebGPU swap chain — racing a `create()` on the same
  // context, and whichever lands last decides whether the display can draw again.
  //
  // Defensive: no consumer reaches it today, because all three remount instead.
  // A synteny band's section sits inside a Fragment keyed on `view.id`, and the
  // `setViews` that replaces the levels mints fresh view ids along with them; a
  // dotplot's model is its own view; and a display-type swap changes the element
  // type, since no two display types registered for one track type share a
  // `ReactComponent`. Each of those is one edit away from not being true, and
  // what this costs is a ref and a compare.
  //
  // During render rather than in an effect, because the effect below must never
  // observe the mismatched pair — a new model with the previous one's element.
  // This is React's documented "adjust state when a prop changes": the render
  // whose output is discarded is this one, before anything commits.
  //
  // The backoff a departing model armed is cancelled by the effect below, not
  // here: a `clearTimeout` during render is a side effect, which `retry()` and
  // `onRestored` can do and this cannot.
  const lastModelRef = useRef(model)
  if (lastModelRef.current !== model) {
    lastModelRef.current = model
    contextLostRef.current = false
    budgetOf(budgetRef).reset()
    setContextVersion(v => v + 1)
  }

  // A new factory builds a new backend, which must not race the old one's
  // `dispose()` on the element it was using, for the reason above. A factory
  // new on every render (an inline one, which published plugins can pass, or
  // pass down as a prop) would remount a fresh canvas and context on each, so
  // one that changes again within FACTORY_CHURN_MS of its last committed
  // change is left to rebuild on the element it has, and named once in
  // development. The committed change is what catches a prop new on each
  // parent render: the render the remount triggers sees the same factory.
  const lastFactoryRef = useRef(factory)
  const committedFactoryRef = useRef(factory)
  const recentFactoryTimerRef = useRef<
    ReturnType<typeof setTimeout> | undefined
  >(undefined)
  const factoryChurnRef = useRef(false)
  if (lastFactoryRef.current === factory) {
    factoryChurnRef.current = false
  } else {
    const churning =
      factoryChurnRef.current || recentFactoryTimerRef.current !== undefined
    lastFactoryRef.current = factory
    factoryChurnRef.current = true
    if (!churning) {
      setContextVersion(v => v + 1)
    }
  }
  useEffect(() => {
    if (committedFactoryRef.current !== factory) {
      committedFactoryRef.current = factory
      clearTimeout(recentFactoryTimerRef.current)
      recentFactoryTimerRef.current = setTimeout(() => {
        recentFactoryTimerRef.current = undefined
      }, FACTORY_CHURN_MS)
    }
  })
  useEffect(
    () => () => {
      clearTimeout(recentFactoryTimerRef.current)
    },
    [],
  )
  const unstableFactory = factoryChurnRef.current
  useEffect(() => {
    if (
      unstableFactory &&
      process.env.NODE_ENV !== 'production' &&
      !warnedUnstableFactory
    ) {
      warnedUnstableFactory = true
      console.warn(
        'useRenderingBackend: the factory is a new function on every render, so the backend is rebuilt on each; bind it outside the component or memoize it',
      )
    }
  })

  // What a genuine `webglcontextrestored` and a manual Retry both mean: the
  // trouble is over, so cancel what is pending and start a clean budget.
  function startOver() {
    clearTimeout(lossReportTimerRef.current)
    lossReportTimerRef.current = undefined
    clearTimeout(recoverTimerRef.current)
    recoverTimerRef.current = undefined
    contextLostRef.current = false
    budgetOf(budgetRef).reset()
  }

  useEffect(() => {
    if (canvas) {
      const onLost = (e: Event) => {
        // preventDefault is what permits `webglcontextrestored` at all; the timer
        // below is the wait for it
        e.preventDefault()
        contextLostRef.current = true
        clearTimeout(lossReportTimerRef.current)
        lossReportTimerRef.current = setTimeout(() => {
          lossReportTimerRef.current = undefined
          if (nodeAlive(model)) {
            model.setRenderError(createGpuContextLostError())
          }
        }, CONTEXT_LOST_REPORT_GRACE_MS)
      }
      const onRestored = () => {
        // browser recovered on its own: rebuild, since every GL object from the
        // old context is dead even though `isContextLost()` now reads false
        startOver()
        setContextVersion(v => v + 1)
      }
      canvas.addEventListener('webglcontextlost', onLost)
      canvas.addEventListener('webglcontextrestored', onRestored)
      return () => {
        // Drop a report still in its grace window: nothing left to recover, and
        // `renderError` outranks every other phase, so a late one would replace a
        // legitimate too-large banner with a GPU error.
        clearTimeout(lossReportTimerRef.current)
        lossReportTimerRef.current = undefined
        canvas.removeEventListener('webglcontextlost', onLost)
        canvas.removeEventListener('webglcontextrestored', onRestored)
      }
    }
    return undefined
  }, [canvas, model])

  // The third site that resets the recovery state, alongside `retry()` and
  // `onRestored`, and like them it cancels the pending backoff first. A timer
  // armed for the model that left bumps `contextVersion` when it fires, which
  // rebuilds a device, pipeline set and swap chain for a display with nothing
  // wrong with it — and until it fires it occupies the one-pending-timer guard
  // below, so the arriving model cannot arm the recovery it is owed.
  useEffect(() => {
    clearTimeout(recoverTimerRef.current)
    recoverTimerRef.current = undefined
  }, [model])

  // Auto-recover a context-loss-induced error: re-init on bounded backoff. Gated
  // on `contextLostRef` so non-GPU render errors are never auto-retried, and on
  // a one-pending-timer guard so it schedules at most one attempt at a time. The
  // budget is spent only when an attempt is actually scheduled, so a context
  // that keeps re-losing climbs to the cap then stops — never spins.
  // Runs every render (no dep array) on purpose: the guards make it idempotent,
  // and depending on `model.renderError` is unreliable here (a plain re-render
  // can miss the value transition). The unmount cleanup is the separate effect
  // below. `exhausted` latches the give-up: recording past it every render
  // would let a lapsed window auto-recover a display that had given up.
  useEffect(() => {
    const budget = budgetOf(budgetRef)
    if (
      model.renderError &&
      contextLostRef.current &&
      !budget.exhausted &&
      recoverTimerRef.current === undefined &&
      budget.record(performance.now()) === 'recover'
    ) {
      const delay = CONTEXT_RECOVER_BASE_MS * 2 ** (budget.attempt - 1)
      recoverTimerRef.current = setTimeout(() => {
        recoverTimerRef.current = undefined
        if (nodeAlive(model)) {
          model.setRenderError(undefined)
        }
        setContextVersion(v => v + 1)
      }, delay)
    }
  })

  // Clear any pending loss-report / auto-recovery timer on unmount.
  useEffect(
    () => () => {
      clearTimeout(lossReportTimerRef.current)
      clearTimeout(recoverTimerRef.current)
    },
    [],
  )

  // WebGPU device loss. This re-inits with no grace window and no
  // `renderError`, because `gpuDevice` has already dropped the dead device and
  // the next `getGpuDevice()` acquires a fresh one. It is not invisible: the
  // re-init's cleanup runs `stopRenderingBackend`, which clears `canvasDrawn`,
  // so the phase reads `loading` and `data-display-drawn` is false until the
  // first frame, as after `webglcontextrestored` and a bfcache `pageshow`. It
  // is bounded by the same budget as the WebGL path, and for a sharper reason. A WebGL loss that
  // never recovers is at least *reported*: it sets `renderError`, which is what
  // unmounts the canvas. Nothing reports this one, so an uncapped version of it
  // is a display that re-initializes against a dying device forever, silently,
  // for as long as the tab is open. On give-up it says so instead.
  useEffect(
    () =>
      onDeviceLost(() => {
        const budget = budgetOf(budgetRef)
        if (!budget.exhausted) {
          if (budget.record(performance.now()) === 'recover') {
            setContextVersion(v => v + 1)
          } else if (nodeAlive(model)) {
            model.setRenderError(createGpuDeviceLostError())
          }
        }
      }),
    [model],
  )

  useEffect(() => {
    const handleGlobalPageHide = () => {
      rendererRef.current?.dispose()
      rendererRef.current = null
      // On a bfcache freeze this timer thaws AFTER pageshow rebuilt the backend,
      // bannering a working canvas.
      clearTimeout(lossReportTimerRef.current)
      lossReportTimerRef.current = undefined
      // Also clear the model's backend reference — not just dispose the GPU
      // object. On a bfcache navigate-away the component is frozen, not
      // unmounted, so the effect cleanup never runs; leaving
      // currentRenderingBackend pointing at the disposed backend would let the
      // upload/render autoruns fire against dead GPU state on restore. With it
      // cleared, those autoruns no-op (they guard `backend === undefined`) until
      // pageshow rebuilds a fresh one.
      if (nodeAlive(model)) {
        model.stopRenderingBackend()
      }
    }
    const handleGlobalPageShow = (e: PageTransitionEvent) => {
      // Restored from bfcache (persisted): the canvas DOM node survived but its
      // backend was disposed on pagehide. Bump contextVersion so the init effect
      // re-runs and builds a fresh backend for the same canvas.
      if (e.persisted) {
        setContextVersion(v => v + 1)
      }
    }
    window.addEventListener('pagehide', handleGlobalPageHide, true)
    window.addEventListener('pageshow', handleGlobalPageShow, true)
    return () => {
      window.removeEventListener('pagehide', handleGlobalPageHide, true)
      window.removeEventListener('pageshow', handleGlobalPageShow, true)
    }
  }, [model])

  useEffect(() => {
    // Initialize the element the component is CURRENTLY showing, which the
    // `canvas` state alone does not identify. Bumping `contextVersion` remounts
    // the canvas, and the ref callback's `setCanvas(node2)` lands in a later
    // render than the commit that swapped the element — so this effect runs once
    // with the new version still paired to the previous, now-superseded element.
    // Initializing there builds an entire backend (device, pipelines, swap
    // chain) on an element nothing can see, attaches it, and discards it on the
    // next render. That was the second live init behind the WebGPU swap-chain
    // race: two overlapping `factory` calls whose teardown order decided which
    // context was left configured.
    //
    // Compared against the ref rather than `canvas.isConnected`, which answers
    // this only for a host that mounts into the document and would silently
    // refuse to initialize for one that does not.
    if (canvas && canvas === currentCanvasRef.current) {
      let cancelled = false
      let backend: RenderingBackendType | null = null
      factory(canvas)
        .then(r => {
          if (cancelled) {
            r.dispose()
          } else {
            backend = r
            rendererRef.current = r
            // Route HAL out-of-memory / over-device-limit allocation failures to
            // renderError so an over-large view shows an error overlay (with a
            // manual Retry) instead of a silently-blank canvas. Not gated on
            // contextLostRef, so it never auto-retries — an OOM recurs on retry.
            r.setErrorHandler(e => {
              if (!cancelled && nodeAlive(model)) {
                model.setRenderError(e)
              }
            })
            // init produced a backend: clear the context-loss scoping flag so a
            // later non-GPU error isn't mistaken for a context loss. The attempt
            // counter is deliberately NOT reset here — a context that resolves
            // then immediately re-loses must keep climbing toward the cap rather
            // than spin forever; only a real restore / manual retry resets it.
            contextLostRef.current = false
            if (nodeAlive(model)) {
              model.setRenderError(undefined)
              model.startRenderingBackend(r)
            }
          }
        })
        .catch((e: unknown) => {
          if (!cancelled && nodeAlive(model)) {
            model.setRenderError(e)
          }
        })

      return () => {
        cancelled = true
        backend?.dispose()
        rendererRef.current = null
        if (nodeAlive(model)) {
          model.stopRenderingBackend()
        }
      }
    }
    return undefined
  }, [canvas, contextVersion, factory, model])

  // Watch the canvas rather than the track container: the canvas is the element
  // whose size the released targets were allocated for, so this is the one
  // signal for every display in every view, with no view-level plumbing. Where
  // `IntersectionObserver` is missing (jsdom, SSR) nothing ever sets the flag
  // and the display draws exactly as it did before.
  useEffect(() => {
    if (canvas && typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(
        entries => {
          const entry = entries.at(-1)
          if (entry && nodeAlive(model)) {
            model.setOffScreen(!entry.isIntersecting)
          }
        },
        {
          root: scrollPortOf(canvas),
          rootMargin: `${OFFSCREEN_RELEASE_BAND} 0px`,
        },
      )
      observer.observe(canvas)
      return () => {
        observer.disconnect()
        if (nodeAlive(model)) {
          model.setOffScreen(false)
        }
      }
    }
    return undefined
  }, [canvas, model])

  useTabVisibilityRerender(() => {
    if (nodeAlive(model)) {
      model.renderNow()
    }
  })

  function retry() {
    startOver()
    if (nodeAlive(model)) {
      model.setRenderError(undefined)
    }
    setContextVersion(v => v + 1)
  }

  // `error` is sourced from model volatile, not React-local hook state: the
  // model owns the terminal state, the hook only writes/reads it. Returned for
  // standalone consumers (dotplot, synteny) that render their own banner;
  // DisplayChrome reads `model.renderError` directly.
  //
  // `canvasKey` must reach the `<canvas key=…>` of EVERY consumer, not just the
  // standalone ones. A re-init needs an element that never held a context:
  // `getContext('webgl2')` keeps returning the lost one, `getContext('2d')`
  // returns null on any element that once had WebGL, and more generally a
  // canvas's context kind is permanent — so a re-init whose ladder lands on a
  // different rung than last time cannot bind at all.
  //
  // This used to say DisplayChrome consumers got it free, because `renderError`
  // unmounts the canvas. That covers only a *reported* loss: `onRestored`,
  // `onDeviceLost` and the bfcache `pageshow` above all bump `contextVersion`
  // and deliberately set no `renderError`, and those reused the element.
  // `DisplayChromeBase` now keys its render-prop body on this value, and the
  // standalone consumers get it from `RenderCanvas`.
  return {
    canvas,
    canvasRef,
    error: model.renderError,
    retry,
    canvasKey: contextVersion,
  }
}
