import { morphClockMs } from '@jbrowse/core/util/animationAllowed'
import { leadingEdgeAutorun } from '@jbrowse/core/util/leadingEdgeAutorun'
import { addDisposer, isAlive } from '@jbrowse/mobx-state-tree'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'
import { untracked } from 'mobx'

import { containingHost } from './foundationView.ts'

import type { RegionHost } from './regionHost.ts'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

// This ESM package builds without @types/node, but consuming bundlers
// (webpack/vite) still string-replace `process.env.NODE_ENV`, so keep the
// reference and give it a minimal module-scoped type for tsc.
declare const process: { env: { NODE_ENV?: string } }

/**
 * Install an autorun on a display whose body only runs once the containing LGV
 * is initialized (measured width + ready assemblies). Centralizes the
 * `if (!view.initialized) return` guard every LGV-display autorun needs: before
 * init, view-derived getters like `view.width` throw by design, so a body that
 * reads them must not run yet. `initialized` is observable, so the body re-runs
 * automatically the moment the view becomes ready. The view is passed in so
 * callers don't re-fetch it.
 *
 * The body also skips a dead node, which is the fetch skeleton's rule
 * (`installFetch` checks liveness above every gate) reaching the autoruns that
 * do not go through it.
 *
 * **`delay` is leading-edge**, not MobX's trailing-edge `{ delay }`: the first
 * run is one microtask away rather than a full delay, and the debounce arms only
 * once the body returns `true`. A pre-init run therefore costs nothing, which is
 * also why the not-initialized branch cannot report work. See
 * {@link leadingEdgeAutorun}.
 */
export function autorunOnReadyView(
  self: IAnyStateTreeNode,
  fn: (view: RegionHost) => boolean | void,
  {
    name,
    delay,
    idleLeading,
    skipWait,
  }: {
    name: string
    delay?: number
    idleLeading?: boolean
    skipWait?: (view: RegionHost) => boolean
  },
) {
  const body = () => {
    // The skeleton's rule, ported: liveness above the walk, because the walk
    // IS this body's first read and it warns then throws once the node has
    // left the tree. `installFetch` checks it above every gate; the per-region
    // family reaches its gates through here instead, so here is where it has
    // to be — which covers the other three autoruns that family installs and
    // every display-level one on this helper besides.
    if (!isAlive(self)) {
      return false
    }
    const view = containingHost(self)
    return view.initialized ? fn(view) : false
  }
  if (delay === undefined) {
    namedAutorun(self, body, { name })
  } else {
    leadingEdgeAutorun(self, body, {
      name,
      delay,
      idleLeading,
      skipWait:
        skipWait && (() => isAlive(self) && skipWait(containingHost(self))),
    })
  }
}

/**
 * Run `clear` whenever the containing view's `displayedRegions` reference
 * changes (chromosome navigation, region reorder, etc). Use for state keyed by
 * `displayedRegionIndex` that intentionally survives `clearAllRpcData` —
 * chromosome navigation reuses indices, so an entry left over from chr1 would
 * be applied to chr2. `CoarseTierMixin`'s held payloads are the case to read.
 * Plugins whose entire per-region data clears through
 * `clearDisplaySpecificData` don't need this — the per-region family's own
 * `DisplayedRegionsChange` autorun already covers them.
 *
 * **Gate state is not on this helper**, and the byte gate's own autorun is why:
 * a measurement stops describing the fetch a display would make on a tier swap
 * as well as on navigation, so `RegionTooLargeMixin` watches both and clears
 * both axes together (`clearGateMeasurements`). The density counts were on
 * this helper and so survived a tier swap the byte estimate was dropped for.
 */
export function onDisplayedRegionsChange(
  self: IAnyStateTreeNode,
  clear: () => void,
  name = 'OnDisplayedRegionsChange',
) {
  autorunOnReadyView(
    self,
    view => {
      void view.displayedRegions
      clear()
    },
    { name },
  )
}

/**
 * Lapse a held fetch when the viewport moves: `lapseHeldFetch()` whenever
 * `fetchHeld`, which each family's foundation defines. Held data stays loaded
 * and drawn, so the fetch autorun asks for only what never landed. Both LGV
 * families install it; the comparative family does not, for the reason in
 * `installComparativeFetchAutorun`'s docstring.
 */
export function lapseHeldFetchOnViewportChange(
  self: IAnyStateTreeNode & {
    fetchHeld: boolean
    lapseHeldFetch: () => void
  },
  { name }: { name: string },
) {
  autorunOnReadyView(
    self,
    view => {
      void view.visibleBlocks
      // eslint-disable-next-line no-restricted-syntax -- self-write: lapseHeldFetch clears what fetchHeld reads
      if (untracked(() => self.fetchHeld)) {
        self.lapseHeldFetch()
      }
    },
    { name },
  )
}

/**
 * End a display's transition at `endMs` whatever its frame loop did. The loop
 * is the component's, and one that never runs — a display not mounted, a
 * hidden tab — would hold `animating`, and every capture wait on it, for good.
 * `endMs` is undefined while nothing moves.
 */
export function installAnimationDeadline(
  self: IAnyStateTreeNode,
  endMs: () => number | undefined,
  end: () => void,
  name: string,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  addDisposer(self, () => {
    clearTimeout(timer)
  })
  namedAutorun(
    self,
    () => {
      clearTimeout(timer)
      const at = endMs()
      if (at !== undefined) {
        timer = setTimeout(
          () => {
            if (isAlive(self)) {
              end()
            }
          },
          Math.max(0, at - morphClockMs()),
        )
      }
    },
    { name },
  )
}

/**
 * Dev-only feedback-loop guard for the (undelayed) `SettingsInvalidate` autorun.
 * The classic `rpcProps()` trap (reference/FETCH_KEYS.md §"rpcProps() loop trap") puts a
 * fetch-derived value in `rpcProps()`, so the autorun that reads it and clears
 * fetched data re-invalidates itself — MobX runs it until its 100-iteration
 * convergence guard throws a cryptic "Reaction doesn't converge". Call this at
 * the top of the body's mutating section: it throws a message naming the actual
 * cause the first time the body re-fires far more times in one synchronous tick
 * than any real settings change could, and — because it throws *before* the
 * `clearAllRpcData()` that perpetuates the cycle — that iteration's invalidating
 * mutation never runs, breaking the loop. No-op in production. (The debounced
 * `installGlobalFetchAutorun` variant loops on the async-fetch cadence, not
 * synchronously, so this within-tick counter does not catch it — that hazard is
 * documented at the call site instead.)
 */
export function makeSettingsLoopGuard(name: string): () => void {
  if (process.env.NODE_ENV === 'production') {
    return () => {}
  }
  let firesThisTick = 0
  let resetScheduled = false
  return () => {
    firesThisTick += 1
    if (!resetScheduled) {
      resetScheduled = true
      // Runs once the synchronous tick unwinds; a runaway loop never yields to
      // it, so the counter keeps climbing until the throw below.
      queueMicrotask(() => {
        firesThisTick = 0
        resetScheduled = false
      })
    }
    if (firesThisTick > 50) {
      throw new Error(
        `${name} re-fired >50× in one synchronous tick — a fetch-derived value ` +
          `is almost certainly in rpcProps(), so invalidating the fetch changes ` +
          `rpcProps() and re-invalidates it. See agent-docs/reference/` +
          `FETCH_KEYS.md#rpcprops-loop-trap-and-how-to-break-it: rpcProps() ` +
          `must read only user-controlled settings.`,
      )
    }
  }
}
