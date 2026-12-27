import { isAlive } from '@jbrowse/mobx-state-tree'
import { observable, runInAction } from 'mobx'

import { makeAbortError } from './aborting.ts'
import {
  createStatusWindow,
  statusFraction,
  statusMessageText,
} from './progress.ts'

import type { RpcStatus, StatusStream, StatusWindow } from './progress.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * Where a rotation reports, in the one of two modes the host is actually in.
 *
 * A union rather than one shape with an optional window, because the two modes
 * do not use the same member and the optional version required the one that is
 * dead in the lending mode: when a host lends its `statusWindow` the rotation
 * writes through the window and never calls `setStatusMessage`, so a caller
 * supplying both got silence from the half it thought it was wiring up.
 * `FetchMixin` was that caller.
 */
export type StatusReporter =
  | {
      /**
       * The host's own window, present on any display composing `FetchMixin`.
       * The rotation reports through it rather than opening a SECOND on the
       * same status field — which is what one-window-per-owner exists to
       * prevent.
       */
      statusWindow: StatusWindow
      setStatusMessage?: never
    }
  | {
      /**
       * The sink for the window the rotation opens for itself: the mode of a
       * fetch on a host with no window of its own — the prerequisite reads,
       * chord, the breakpoint overlay — along with every
       * {@link createStatusChannel} holder. The comparative displays this
       * helper was written for lend a window now (ADR-105).
       */
      setStatusMessage: (status?: RpcStatus) => void
      statusWindow?: never
    }

/**
 * A {@link StatusReporter} a model can hold in **one** volatile, for something
 * that has one operation to narrate and no reason to grow a status vocabulary
 * of its own. `ProgressChip` takes `message`/`fraction` straight off it.
 *
 * The alternative is what every display does: two volatiles and an action
 * calling {@link statusMessageText} and {@link statusFraction}. That is the
 * right shape where the fields are part of the model's own surface —
 * `BaseDisplay` and `FetchMixin` declare them because half the display API reads
 * them — and a lot of declaration for a view that wants a corner chip while one
 * fetch runs. A plain function rather than a mixin because a compose layer is
 * what the model chains here cannot afford (ADR-041).
 */
export interface StatusChannel {
  setStatusMessage: (status?: RpcStatus) => void
  readonly message: string | undefined
  readonly fraction: number | undefined
}

export function createStatusChannel(): StatusChannel {
  // MobX rather than MST, so this is a value a model can hold rather than a
  // node it has to parent. A volatile is `observable.ref`, so the fields have
  // to be observable in their own right for a component to see them move.
  const state = observable(
    {
      message: undefined as string | undefined,
      fraction: undefined as number | undefined,
    },
    {},
    { deep: false },
  )
  return {
    get message() {
      return state.message
    },
    get fraction() {
      return state.fraction
    },
    setStatusMessage(status?: RpcStatus) {
      // its own action: the rotation calls this from a status callback, which
      // fires after an await and so outside whatever MST action started the
      // fetch
      runInAction(() => {
        state.message = statusMessageText(status)
        state.fraction = statusFraction(status)
      })
    },
  }
}

export interface ActiveFetch {
  signal: AbortSignal
  /**
   * True only while this is still the most recent fetch AND `self` is alive.
   * Gate every post-await write — result commit, error set — on it so a
   * superseded or torn-down fetch never writes back.
   */
  isCurrent: () => boolean
  /**
   * RPC `statusCallback` for this fetch's slot on the status window, gated by
   * `isCurrent` so a superseded fetch's late status can't repaint the field.
   * Pass it straight as the RPC `statusCallback` arg.
   */
  statusCallback: (status: RpcStatus) => void
  /**
   * Call in the `finally` of the run that owns this fetch: closes `isCurrent`
   * and retires this fetch's status slot, which blanks the field only if no
   * other operation on the host is still reporting.
   *
   * Both together, because a caller doing it by hand gets a subset.
   * `isCurrent` is `signal === current && isAlive`, and a run that *completes*
   * never rotates its own signal — so without this the guard stays open past the
   * work and a trailing write lands on top of a hand-written
   * `setStatusMessage(undefined)` up to a window later.
   *
   * A superseded run's slot is already retired by the `begin()` that replaced
   * it, so its `end()` only closes the guard.
   */
  end: () => void
}

/**
 * Latest-wins abort rotation for a fetch. Each `begin()` aborts the prior
 * fetch and returns a fresh signal plus an `isCurrent()` guard that captures
 * this run — gate every post-await write on it and a superseded or torn-down
 * fetch can never clobber fresher data. The guard is the return value, so a
 * caller can't forget to compare by hand.
 *
 * `end()` in the run's `finally` is the other half, and for the same reason —
 * see {@link ActiveFetch.end} for the two things it does together.
 *
 * Owns the controller and the status channel; the caller keeps its own
 * loading/error/commit side-effects. `FetchMixin` holds one as
 * `fetchRotation`, so `cancelFetch` can reach it; `runFetch` runs on it and the
 * fetch installers borrow it. `CoarseTierMixin` holds its own, so navigation
 * and the user's Cancel can reach the summary read without the detail fetch's
 * supersede reaching it. `installFetch` creates one for an installation lent
 * none, a click's read goes through `FetchMixin`'s `clickRotation`, and a host
 * with a further operation holds another directly (`withDiagonalizeProgress`,
 * the mark display's plot scan).
 *
 * `report` is passed rather than read off `self`, so where the status lands is
 * the caller's decision and not a shape this imposes. A display passes itself —
 * its status fields are part of its own API, and one composing `FetchMixin`
 * passes the model-wide window along with them (see `StatusReporter`).
 * Anything with one operation to narrate and no status vocabulary of its own
 * passes a {@link createStatusChannel}, which is one volatile instead of two
 * fields and an action.
 */
export type AbortRotation = ReturnType<typeof createAbortRotation>

export function createAbortRotation(
  self: IStateTreeNode,
  report: StatusReporter,
) {
  let current: AbortController | undefined
  // The host's window when it has one, so a display composing `FetchMixin` has
  // one window rather than two writing one field; our own otherwise. Lent means
  // this fetch is one slot beside the host's others rather than a second writer
  // (ADR-081), which is why `end()` no longer has to ask whether it owns the
  // field.
  const lent = report.statusWindow !== undefined
  const statusWindow = report.statusWindow
    ? report.statusWindow
    : // the one place the field is touched, so the liveness check covers a
      // stream's statuses and the clear that ends it alike
      createStatusWindow((status: RpcStatus | undefined) => {
        if (isAlive(self)) {
          report.setStatusMessage(status)
        }
      })
  let openStream: StatusStream | undefined
  /**
   * Stop the in-flight fetch without starting one, and retire its slot.
   *
   * Dropping `current` rather than only aborting it is what closes every
   * outstanding guard: `isCurrent` compares against this field, so one
   * assignment makes a fetch already past its await stale, whether it is the one
   * being cancelled or a superseded predecessor still unwinding.
   *
   * Retiring, not blanking — the field goes blank only if this was the last
   * operation reporting on it (ADR-081).
   *
   * Named rather than reached through `this`, so a destructured `dispose` still
   * works: `addDisposer(self, rotation.dispose)` is a shape callers reach for.
   */
  const cancel = () => {
    current?.abort()
    current = undefined
    // a fetch in flight when this is called never reaches its `finally`, and a
    // slot nobody retires goes on voting
    openStream?.clear()
    openStream = undefined
  }
  const begin = (): ActiveFetch => {
    current?.abort()
    const controller = new AbortController()
    current = controller
    // `ended` is the term a completed fetch has no other way to express: the
    // controller comparison catches a SUPERSEDED one, but a fetch that simply
    // finished still holds the current one. The stream reads it as well as
    // the caller's commit guard, which is why both go through this closure.
    let ended = false
    const isCurrent = () => !ended && controller === current && isAlive(self)
    // Opened before the superseded slot retires, so the window is never idle
    // across the handover and the label on screen survives it (ADR-080).
    // Retired here rather than left to the superseded run's `finally`, which
    // comes only when its work settles — and a CRAM record read, or a shared
    // `cachedSetup` parse the replacement rejoins, runs on past the abort,
    // its last reading summed into this fetch's bar the whole time.
    const stream = statusWindow.open({ isCurrent })
    openStream?.clear()
    openStream = stream
    return {
      signal: controller.signal,
      isCurrent,
      statusCallback: stream.statusCallback,
      end() {
        ended = true
        if (openStream === stream) {
          openStream = undefined
        }
        stream.clear()
      },
    }
  }
  return {
    begin,
    /**
     * One read under this rotation, for a click: aborted by the next, and
     * rejecting as aborted where its answer or its failure comes after that
     * or after the display closed, so the caller acts on the newest only.
     */
    async run<T>(
      read: (
        handles: Pick<ActiveFetch, 'signal' | 'statusCallback'>,
      ) => Promise<T>,
    ) {
      const { signal, statusCallback, isCurrent, end } = begin()
      try {
        const answer = await read({ signal, statusCallback })
        if (!isCurrent()) {
          throw makeAbortError()
        }
        return answer
      } catch (e) {
        throw isCurrent() ? e : makeAbortError()
      } finally {
        end()
      }
    },
    cancel,
    dispose() {
      cancel()
      // the window outlives the fetch: a trailing write is queued on a timer,
      // and while the sink's `isCurrent` makes it a no-op rather than a write to
      // a dead node, the timer itself still stands for up to a window past
      // teardown. Only ours — resetting a lent one drops a write the host's
      // other operations are still owed.
      if (!lent) {
        statusWindow.reset()
      }
    },
  }
}
