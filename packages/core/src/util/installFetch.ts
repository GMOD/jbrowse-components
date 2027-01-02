import { addDisposer, isAlive } from '@jbrowse/mobx-state-tree'
import { observable, runInAction, untracked } from 'mobx'

import {
  assertDisplayContract,
  makeRetryContractCheck,
} from '../pluggableElementTypes/models/assertDisplayContract.ts'
import { handleFetchError } from './aborting.ts'
import { createAbortRotation } from './createAbortRotation.ts'
import { makeFetchContext } from './fetchContext.ts'
import { isDataCurrent } from './isDataCurrent.ts'
import { leadingEdgeAutorun } from './leadingEdgeAutorun.ts'

import type {
  ActiveFetch,
  StatusReporter,
  AbortRotation,
} from './createAbortRotation.ts'
import type { FetchContext } from './fetchContext.ts'
import type { FetchPhases } from './fetchPhases.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The bookkeeping a family hangs off one fetch, beside the phases. Each of the
 * five fetches in the tree fills a different subset, and that subset is the
 * only thing about them that genuinely differs.
 */
export interface FetchLifecycle {
  /**
   * Where the fetch's error lands, and the **clear-at-start rule** in the same
   * parameter: it is called with `undefined` the moment a run begins, so a
   * banner from a failed attempt cannot stand over the result a retriggered
   * run commits — a fetch re-fires on reads that never pass through `reload()`'s
   * own clear (an adapter edit, an un-minimize, a pan). One function rather
   * than a clear plus an `onError`, because a caller given two can supply one.
   *
   * A host with no error state of its own answers only the failure (the
   * breakpoint overlay raises a session notification), which is why the
   * argument is optional rather than the call being conditional.
   */
  setError: (error?: unknown) => void
  /**
   * Runs synchronously as the fetch starts, after the rotation has superseded
   * whatever it replaced: the loading flag (`FetchMixin`'s `activeSignal`,
   * through `fetchMixinLifecycle`), and anything a display blanks
   * because it has no freshness signature to keep stale data honest with
   * (chord's refName map).
   *
   * Takes the signal rather than the whole {@link ActiveFetch}: publishing it is
   * the only thing any implementation does with the fetch, and the guard and
   * the status slot are the skeleton's to hand out — through `ctx`, where a
   * `run` gets them pre-wired.
   */
  onBegin?: (signal: AbortSignal) => void
  /**
   * Runs in the `finally`, before the rotation's `end()`. `current` is this
   * run's own guard, already evaluated: a **superseded** run must not clear the
   * loading flag the run that replaced it just set, and it is the only exit
   * that reaches here without having gone through either the commit or the
   * error path.
   */
  onEnd?: (current: boolean) => void
}

/**
 * One fetch, once: **begin → clear the error → run → commit if still current →
 * {@link handleFetchError} → end**.
 *
 * That sequence was written five times — `FetchMixin.runFetch`, the
 * prerequisite skeleton, the comparative installer, the circular view's chord
 * fetch and the breakpoint split view's overlay fetch — and each copy was
 * missing a different rule: no rotation at all, an error publish guarded on
 * liveness but not currency, no clear at the start, a `finally` that stranded
 * the loading flag on an abort. The rules only pay for themselves by being the
 * same everywhere, so they live here and the differences are parameters.
 *
 * `active` comes from a {@link createAbortRotation} `begin()` the caller
 * already made, because who owns the rotation is one of the real differences: a
 * display's *primary* fetch rotates through `FetchMixin`, so `cancelFetch` can
 * reach it, while every other fetch's rotation lives in its installer's closure
 * ({@link installFetch}).
 *
 * **Called synchronously by every caller**, so its own prefix down to the first
 * `await` — and `run`'s prefix with it — executes wherever the caller was.
 * `installFetch` puts that inside `untracked`; `FetchMixin.runFetch` is an MST
 * flow, and so an action, which MobX runs untracked already.
 */
export async function runFetchOnce<TArgs, TResult>(
  self: IStateTreeNode,
  active: ActiveFetch,
  args: TArgs,
  {
    run,
    commit,
    setError,
    onBegin,
    onEnd,
    onUncommitted,
  }: Pick<FetchPhases<TArgs, TResult, FetchContext>, 'run' | 'commit'> &
    FetchLifecycle & {
      /**
       * The run ended while current and landed nothing: it failed, or answered
       * `undefined`. Never called for a superseded or aborted run.
       */
      onUncommitted?: () => void
    },
) {
  const { signal, isCurrent, statusCallback, end } = active
  // synchronous, so it lands while this run is by construction the current one
  setError(undefined)
  onBegin?.(signal)
  try {
    const result = await run(
      args,
      makeFetchContext(self, {
        signal,
        isStale: () => !isCurrent(),
        statusCallback,
      }),
    )
    if (isCurrent()) {
      // `undefined` is "nothing to commit" — a pre-flight that stopped this
      // fetch — so it is not a result to record
      if (result === undefined) {
        onUncommitted?.()
      } else {
        commit(result, args)
      }
    }
  } catch (e) {
    handleFetchError(e, isCurrent, error => {
      onUncommitted?.()
      setError(error)
    })
  } finally {
    // Both `onEnd` implementations are MST actions on `self`, and a display
    // destroyed mid-fetch — a track closed, a display type switched out from
    // under a load — still resumes here. `beforeDestroy` already aborted the
    // signal, so the bookkeeping is moot on a dead node; calling the action
    // anyway only warns.
    if (isAlive(self)) {
      onEnd?.(isCurrent())
    }
    // last, because it closes the guard `onEnd` reads
    end()
  }
}

/**
 * The host members {@link installFetch}'s autorun body reads for itself, above
 * everything the family supplies.
 *
 * `IStateTreeNode`, never `IAnyStateTreeNode` — the latter resolves to `any`
 * and silently turns off checking for every member below.
 */
export interface FetchSkeletonHost extends IStateTreeNode {
  /**
   * The pure "go again" signal, read unconditionally above every gate. After a
   * failure every other fetch input is unchanged, so nothing but this can
   * rewake the body — and a read placed under a gate drops out of the
   * dependency set on the run that declines, which is a Retry button that
   * works until the first time it is needed.
   */
  reloadCounter: number
  /**
   * The states where this host deliberately fetches nothing, read only by the
   * retry contract check. A decline there is not a dead Retry.
   */
  fetchInert: boolean
  /**
   * A standing user cancel, and the one durability rule for all of them: **a
   * cancel is durable — no fetch trigger un-cancels it.** Read tracked, under
   * `reloadCounter` and above every other gate, so the gesture that reopens it
   * (Retry, or the LGV foundations' clear-on-viewport-change) is in the
   * dependency set of the run it closed.
   *
   * Optional because a host with no cancel affordance has no cancel to be
   * durable — the circular view's chord fetch and the breakpoint overlay fetch
   * offer no Cancel button, so they declare nothing rather than a constant
   * `false`.
   */
  fetchCanceled?: boolean
}

interface InstallFetchOptionsBase<TArgs, TResult>
  extends FetchPhases<TArgs, TResult, FetchContext>, FetchLifecycle {
  /** autorun name, for the MobX devtools/spy stream */
  name: string
  /** how long to coalesce reruns once the body has started work once */
  delay: number
  /** `leadingEdgeAutorun`'s option of the same name */
  idleLeading?: boolean
  /**
   * An extra skip above `prepare`, reported as `gated` rather than `declined`:
   * the skeleton decided before the family's own gate was consulted, so it is
   * not the dead Retry the contract check hunts for. Must be a *tracked* read
   * that flips on the transition to wake on — a minimized track, a view that
   * is not initialized.
   */
  gate?: () => boolean
  /**
   * The freshness signature of a run's args — the freshness gate, declared here
   * rather than folded into `prepare` because **the skeleton owns the half of it
   * that keeps being got wrong.**
   *
   * A run whose key equals the committed one declines, so a gate flip
   * (minimize→expand, a view initializing) re-runs nothing against unchanged
   * inputs. The law (FETCH_KEYS.md §"The global-fetch trigger list"): a gate on a freshness signal must
   * also be invalidated by `reload()`, or Retry re-runs the body straight into
   * the same decline and the button is dead. Every layer that has one made
   * that pairing structural in the end — the global family after arc shipped
   * the bug (`GlobalFetchMixin.reload` drops `loadedFetchKey` in the same
   * action as the bump) — and this is that move for the skeleton: a run whose
   * `reloadCounter` has advanced since the run that last ISSUED a fetch ignores
   * this gate, so nothing has to remember to clear anything. The multi-way
   * synteny display's two dependent fetches shipped the same dead Retry from
   * spelling the comparison in `prepare` with no override to match, which is
   * what this exists to make unspellable.
   *
   * A run for other args that ended with nothing committed overrides it once
   * too. The key still matches on the way back to the committed args, but that
   * run left its error up, or blanked the display in `onBegin`, and only
   * another run undoes either.
   *
   * Separate from `prepare` because they answer different questions and only one
   * of them can strand a display: `prepare` returning `undefined` is "nothing to
   * fetch" (an empty viewport, no gene track configured), which is a legitimate
   * decline forever and no amount of retrying should change it. This is "I have
   * exactly this already", which a retry must be able to override.
   *
   * Omit it where the fetch holds no committed state to compare against — most
   * of them, whose `prepare` returns args unconditionally.
   *
   * A value, compared by `isDataCurrent`: the settings a fetch was issued
   * under go in as the object the worker receives, never as a serialized
   * spelling of it.
   */
  fetchKey?: (args: TArgs) => unknown
  /**
   * The key of the data already committed, when the host keeps one —
   * `KeyedFetchMixin` stamps `loadedFetchKey`, which its `dataCurrent` reads
   * too, so a second stamp would be one more thing to disagree with it.
   * Omitted, the skeleton stamps its own at commit.
   *
   * **Either way the stamp is observable**, and the read is tracked. Zoom A→B
   * issues a fetch for B; zoom back to A before B commits and the re-run
   * declines against the still-A stamp; B then commits and stamps B, and that
   * write is what wakes the autorun to fetch A again. A closure variable would
   * leave data B under viewport A until the next input moved. A
   * `KeyedFetchMixin` host drops B instead (`commitFetchResult`).
   */
  loadedKey?: () => unknown
  /**
   * The predicate form of the freshness gate, for a fetch whose "I have exactly
   * this already" is not key equality: `CoarseTierMixin` holds payloads over a
   * buffered read and answers a viewport that read *contains*, which no key can
   * spell. Same rules as `fetchKey` — declined runs report `declined`, and the
   * same two overrides reopen it — so the comparison lives here and not in
   * `prepare`, where a reload could not reach it. Runs inside the autorun, so
   * what it reads is tracked: read the committed state off an observable, and
   * the commit that changes the answer wakes the declined run.
   *
   * Either this or `fetchKey`, not both.
   */
  heldAnswers?: (args: TArgs) => boolean
  /**
   * Install the two display-contract checks under this name. Omitted
   * by a **secondary** fetch on a host whose primary foundation already
   * installed them: `assertDisplayContract` would report the second install as
   * the double-attach it is built to catch, and a second retry check would
   * consume the same `reloadCounter` bumps as the first.
   */
  contract?: string
}

/**
 * The rotation half is either/or: `report` says where a rotation this installer
 * creates for itself reports, and `rotation` lends the host's own instead — a
 * display composing `FetchMixin` passes its `fetchRotation`, so `cancelFetch`
 * and `cancelFetchByUser` reach the fetch this installs rather than a second
 * rotation they cannot see. A lent rotation already carries its status window,
 * so `report` would be dead beside it — the same either/or `StatusReporter`
 * itself is a union for.
 */
export type InstallFetchOptions<TArgs, TResult> = InstallFetchOptionsBase<
  TArgs,
  TResult
> &
  (
    | {
        /**
         * Where this fetch's status lands. A display passes itself — its status
         * fields are part of its own API, and one composing `FetchMixin` lends
         * the model-wide window so this fetch takes a slot on the one field
         * beside the display's other operations rather than opening a second
         * writer over it. Anything with one operation to narrate passes a
         * `createStatusChannel`.
         */
        report: StatusReporter
        rotation?: never
      }
    | {
        /** the host's own latest-wins rotation, lent whole — see above */
        rotation: AbortRotation
        report?: never
      }
  )

/**
 * The two contract checks every fetch installer owes, together because they are
 * the same doctrine: one reports a foundation attached twice, the other reports
 * a `reload()` the gate still declines — the dead Retry button.
 */
function installContractChecks(self: FetchSkeletonHost, contract: string) {
  assertDisplayContract(self, contract)
  return makeRetryContractCheck(self)
}

/**
 * The rotation for an installation that was lent none: created here, so
 * disposed here — a lent one is the host's, and resetting its status window
 * would drop a write the host's other operations are still owed.
 */
function ownRotation(self: IStateTreeNode, report: StatusReporter) {
  const rotation = createAbortRotation(self, report)
  addDisposer(self, () => {
    rotation.dispose()
  })
  return rotation
}

/**
 * A whole fetch, installed: the rotation, the leading-edge autorun, the
 * unconditional trigger reads, the gates, and {@link runFetchOnce} under them.
 *
 * Every fetch in the tree is this shape except one family — the prerequisite
 * reads (HiC's header, the multi-sample sample list), the two keyed families
 * (`installGlobalFetchAutorun` and `installComparativeFetchAutorun`, which lend
 * `FetchMixin`'s rotation through the `rotation` option so `cancelFetch` and
 * the Cancel button reach the fetch they install), the circular view's chord
 * fetch, the breakpoint overlay fetch and the multi-way synteny display's two
 * DEPENDENT fetches (lane genes, lane links, each gated on the key its own
 * commit stamps) all take it. The
 * exception is the per-region family's `FetchMixin.runFetch`: its trigger is
 * `planRegionFetch`'s autorun and its commits stream per region through
 * `ctx.commitRegion`, so it holds `runFetchOnce` directly and the autorun above
 * it is that foundation's.
 *
 * What a caller supplies is exactly what differs between them: which reads wake
 * it (`prepare`, plus `gate`), what a round trip commits, where the loading
 * flag lives (`onBegin` / `onEnd`) and where the status goes (`report`).
 */
export function installFetch<TArgs, TResult>(
  self: FetchSkeletonHost,
  opts: InstallFetchOptions<TArgs, TResult>,
) {
  const {
    name,
    delay,
    idleLeading,
    gate,
    contract,
    fetchKey,
    loadedKey,
    heldAnswers,
    prepare,
    run,
    commit,
    setError,
    onBegin,
    onEnd,
  } = opts
  const noteFetchAutorunRun =
    contract === undefined ? undefined : installContractChecks(self, contract)
  const lent = opts.rotation
  const rotation = lent === undefined ? ownRotation(self, opts.report) : lent
  // The `reloadCounter` this installation last issued a fetch at. Per
  // installation and per instance, so a host with several fetches gives each its
  // own — and a closure rather than model state, because nothing outside reads
  // it and a volatile would be one more thing a host has to declare.
  let issuedEpoch: number | undefined
  // How many runs for args the held data did not answer ended with nothing
  // committed, and how many had when a fetch was last issued. A count the body
  // only reads, like the reload counter: a flag it cleared would wake it again,
  // and a gate that waits for its own read then refetches without end.
  const failuresElsewhere = observable.box(0, { name: 'failuresElsewhere' })
  let spentFailures = 0
  // The skeleton's own stamp exists only where there is a key to stamp — a
  // fetch with no `fetchKey` never reads it, so allocating one would only feed
  // it `undefined` on every commit. Shallow, because the deep enhancer would
  // swap a stamped key object for an observable copy of it.
  const stamp =
    loadedKey === undefined && fetchKey !== undefined
      ? observable.box<unknown>(undefined, { deep: false })
      : undefined
  const heldKey = loadedKey ?? (() => stamp?.get())
  // the freshness gate in whichever form the caller declared it
  const held =
    heldAnswers !== undefined
      ? heldAnswers
      : fetchKey !== undefined
        ? (args: TArgs) => isDataCurrent(heldKey(), fetchKey(args))
        : undefined
  const commitAndStamp = stamp
    ? (result: TResult, args: TArgs) => {
        runInAction(() => {
          commit(result, args)
          stamp.set(fetchKey?.(args))
        })
      }
    : commit
  leadingEdgeAutorun(
    self,
    // #region voidTracking
    () => {
      // the pure "go again" signal, read unconditionally above every gate so a
      // Retry click re-runs the body even when nothing else moved
      const reloadEpoch = self.reloadCounter
      // Tracked for the same reason as the counter, but this one closes the
      // gate below, so a run that returned before the counter read would drop
      // the one observable that can reopen the gate, and a Cancel could not be
      // undone by Retry. Order, not just position: counter first, then this,
      // then the gates.
      const canceled = self.fetchCanceled === true
      // Above the gate, not only above `prepare`: teardown mutates the
      // observables this body reads before the disposers run, and every `gate`
      // but the breakpoint view's reaches the containing view or track through a
      // parent walk (`host.initialized`, `isMinimized`, `getContainingView`),
      // which throws once the node has left the tree. This catches the destroyed
      // node; the detached-and-still-alive window (ADR-069) is covered only by
      // the walk's own cache. Nothing is reported for a dead node — there is no
      // Retry button left to be dead, and the check would read three more
      // members of the destroyed node to decide it.
      if (!isAlive(self)) {
        return false
      }
      if (canceled || gate?.() === false) {
        noteFetchAutorunRun?.('gated')
        return false
      }
      const args = prepare()
      if (args === undefined) {
        noteFetchAutorunRun?.('declined')
        return false
      }
      // The freshness gate, and the two things that override it. Both are
      // spent at ISSUE where the key is stamped at commit, so a run that fails
      // at the held args waits for Retry, and a reload landing mid-flight is
      // handled by the re-run the counter read above already guarantees.
      //
      // `failuresElsewhere` is read last, so only a run about to decline tracks
      // it: tracked where the args are not held, a failure would wake its own
      // refetch.
      const answered = held?.(args) === true
      if (
        answered &&
        reloadEpoch === issuedEpoch &&
        failuresElsewhere.get() === spentFailures
      ) {
        noteFetchAutorunRun?.('declined')
        return false
      }
      issuedEpoch = reloadEpoch
      noteFetchAutorunRun?.('fetched')
      // `run` is called synchronously, so its prefix down to its first await
      // executes in this derivation; `FetchPhases.run` promises those reads are
      // untracked, and unlike the MST flow the LGV side uses, nothing
      // here makes it so. Whatever the run needs tracked belongs in `prepare`.
      // eslint-disable-next-line no-restricted-syntax -- effect input: run's prefix reads are the fetch's, prepare is the trigger list
      untracked(() => {
        spentFailures = failuresElsewhere.get()
        void runFetchOnce(self, rotation.begin(), args, {
          run,
          commit: commitAndStamp,
          setError,
          onBegin,
          onEnd,
          onUncommitted: () => {
            if (!answered) {
              runInAction(() => {
                failuresElsewhere.set(failuresElsewhere.get() + 1)
              })
            }
          },
        })
      })
      // arms the debounce; the runs that bail above return false and stay on
      // the leading edge, so the first real fetch is immediate while a
      // zoom/pan refetch debounces
      return true
    },
    // #endregion
    { name, delay, idleLeading },
  )
}
