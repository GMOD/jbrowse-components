// adapted from https://github.com/mobxjs/mobx-state-tree
import {
  applySnapshot,
  getEnv,
  getRoot,
  getSnapshot,
  getType,
  isStateTreeNode,
  onPatch,
  resolvePath,
  types,
} from '@jbrowse/mobx-state-tree'

import { deepEqual } from './deepEqual.ts'
import { isInSession } from './sessionServices.ts'

import type {
  IAnyStateTreeNode,
  IDisposer,
  IStateTreeNode,
  Instance,
} from '@jbrowse/mobx-state-tree'

const MAX_HISTORY_LENGTH = 20

// what looking around writes: a pan or zoom in the linear, dotplot and circular
// views, and a click in another workspace panel, a tab switch or a maximize
const VIEWPORT_FIELDS = new Set([
  'activePanelId',
  'activeTabId',
  'maximizedPanelId',
  'windowStartBp',
  'windowWidthBp',
  'bpPerPx',
  'offsetPx',
  'offsetRadians',
  'zoomedBpPerPx',
  'panX',
  'panY',
])

function isViewportPatch(path: string) {
  return VIEWPORT_FIELDS.has(path.slice(path.lastIndexOf('/') + 1))
}

// what a launch writes beside its view, fetching a genome not loaded yet
const LAUNCH_FIELDS = {
  sessionConnections: undefined,
  sessionAssemblies: undefined,
  connectionTextSearchAdapters: undefined,
  connectionTrackConfigs: undefined,
}

/**
 * What a history asks of its target beyond being a node: before a whole-tree
 * apply, a chance to take out, through a door that already knows how, the nodes
 * the incoming snapshot is about to destroy where they stand; after it, a chance
 * to put back what the apply could not; and before the history is read, to write
 * the edits its snapshot does not hold yet.
 *
 * Duck-typed because core cannot import product-core, where the session's views
 * and their teardown live. Anything else this is pointed at leaves them
 * undefined and the calls are no-ops.
 */
interface SnapshotTarget extends IStateTreeNode {
  focusedViewId?: string
  takeOutViewsMissingFrom?: (snapshot: unknown) => void
  restoreWidgets?: (snapshot: unknown) => void
  savePendingTrackEdits?: () => void
  launchingViewIds?: string[]
  launchesFailed?: boolean
  assemblyManager?: { forgetUnrecognized?: () => void }
}

/**
 * A change that also writes outside the target, such as deleting a track from
 * the config: `redo` makes it, `undo` takes it back, and undo and redo run them
 * before applying the target's snapshot, which cannot carry that part.
 */
export interface HistoryStep {
  redo: () => void
  undo: () => void
}

/** How a history entry differs from the one before it. */
export interface HistoryChange {
  step?: HistoryStep
  /** only looking around, so the first to go when the history is full */
  viewportOnly?: boolean
  /**
   * the views still launching when this was recorded. What they write as they
   * finish updates this entry rather than adding one: undoing to it runs the
   * launch again, so an entry added each time is one no undo gets past.
   */
  launching?: string[]
}

interface ViewsSnapshot {
  views?: { id?: string }[]
}

interface Replay {
  from: unknown
  to: unknown
}

/**
 * Whether `after` differs from `before` only by what launching `ids` writes:
 * their own views, and where the launch has run before, the fields that differ
 * over `replay`, from before that run to after it. Any value in those, since
 * launches that share a field land one at a time.
 */
function onlyLaunchesChanged(
  before: unknown,
  after: unknown,
  ids: string[],
  replay?: Replay,
) {
  const rest = (snapshot: unknown): Record<string, unknown> => ({
    ...(snapshot as object),
    ...LAUNCH_FIELDS,
    // the focus is not part of the history
    focusedViewId: undefined,
    views: (snapshot as ViewsSnapshot).views?.map(view =>
      view.id !== undefined && ids.includes(view.id) ? view.id : view,
    ),
  })
  const was = rest(before)
  const is = rest(after)
  const from = replay && rest(replay.from)
  const to = replay && rest(replay.to)
  return Object.keys({ ...was, ...is }).every(
    key =>
      deepEqual(was[key], is[key]) ||
      // a launch closes no view, so a view closed again is an edit
      (key !== 'views' && !deepEqual(from?.[key], to?.[key])),
  )
}

/**
 * #stateModel TimeTraveller
 * Undo/redo history for a target state-tree node: records snapshots as it
 * changes and exposes canUndo/canRedo with undo/redo actions.
 */
const TimeTraveller = types
  .model('TimeTraveller', {
    undoIdx: -1,
    targetPath: '',
  })
  .volatile(() => ({
    history: [] as unknown[],
    changes: [] as HistoryChange[],
    notTrackingUndo: false,
    hasPendingRecord: false,
  }))
  .views(self => ({
    get canUndo() {
      return (
        (self.undoIdx > 0 || self.hasPendingRecord) && !self.notTrackingUndo
      )
    },
    get canRedo() {
      return (
        self.undoIdx < self.history.length - 1 &&
        !self.hasPendingRecord &&
        !self.notTrackingUndo
      )
    },
  }))
  .actions(self => {
    let targetStore: SnapshotTarget | undefined
    let snapshotDisposer: IDisposer | undefined
    let skipNextUndoState = false
    let debounceTimer: ReturnType<typeof setTimeout> | undefined
    // When the last patch arrived, so one armed timer can decide on its own
    // whether the store has gone quiet — see `armRecording`.
    let lastPatchMs = 0
    let pendingViewportOnly = true
    // while a launch undo or redo started again runs: the entry applied and the
    // one after it, which show what the launch wrote last time
    let replay: Replay | undefined

    const debounceMs = 300

    /**
     * Record a snapshot once the target has been quiet for {@link debounceMs}.
     *
     * A debounce that re-times itself rather than one that is torn down and
     * rebuilt per patch: a wheel zoom writes the view on every animation frame,
     * and clearing plus reinstalling a timer for each of those patches was 320
     * timer installs over a ten-second gesture. An armed timer that finds the
     * store still busy re-arms for the remaining wait instead, so a burst of any
     * length costs one timer.
     */
    const armRecording = (record: () => void) => {
      lastPatchMs = Date.now()
      const fire = () => {
        const quietFor = Date.now() - lastPatchMs
        if (quietFor < debounceMs) {
          debounceTimer = setTimeout(fire, debounceMs - quietFor)
        } else {
          debounceTimer = undefined
          record()
        }
      }
      debounceTimer ??= setTimeout(fire, debounceMs)
    }

    /**
     * Apply `history[undoIdx]` to the target without recording it. The flag
     * brackets the whole `applySnapshot` — patches are emitted synchronously
     * inside it, and there are as many as there are changed leaves — and is
     * lowered in a `finally` so a rejected snapshot can't leave recording off
     * for good. Lowering it here rather than in the patch handler is the point:
     * the handler cannot tell the last patch of an applySnapshot from the first
     * patch of the user's next edit.
     *
     * A local function, not an action, so it stays off the model's API.
     */
    function applyHistoryState(index: number, outside?: () => void) {
      if (!targetStore) {
        return
      }
      const snapshot = self.history[index]
      const before = targetStore.launchingViewIds ?? []
      skipNextUndoState = true
      try {
        outside?.()
        // ADR-069. `applySnapshot` reconciles by identifier, so it DESTROYS
        // every node the target snapshot does not keep — in place, inside this
        // action, with the components still mounted over them and the action's
        // reactions due at its `endBatch`. That is the sequence `removeView`
        // detaches to avoid, reached through a door it does not cover, so a
        // view leaving by undo goes out the same one first.
        //
        // Inside the flag, and that is the point of taking the snapshot above:
        // a detach patches the tree, and outside the bracket it would be
        // recorded as an undoable step of its own and shift the history under
        // the index we are applying.
        targetStore.takeOutViewsMissingFrom?.(snapshot)
        // the focus is not part of the history, so it stays where it is
        const { focusedViewId } = targetStore
        applySnapshot(targetStore, { ...(snapshot as object), focusedViewId })
        targetStore.restoreWidgets?.(snapshot)
        const launching = targetStore.launchingViewIds
        // one still running from before is no rerun
        const relaunching = launching?.some(id => !before.includes(id))
        replay =
          relaunching && index + 1 < self.history.length
            ? { from: snapshot, to: self.history[index + 1] }
            : undefined
        if (relaunching) {
          // the genome it needs may be one an earlier undo took away
          targetStore.assemblyManager?.forgetUnrecognized?.()
        }
        self.changes[index] = { ...self.changes[index], launching }
      } finally {
        skipNextUndoState = false
      }
    }

    let recordPending: (() => void) | undefined

    return {
      setHasPendingRecord(value: boolean) {
        self.hasPendingRecord = value
      },
      flushPendingRecord() {
        targetStore?.savePendingTrackEdits?.()
        if (debounceTimer) {
          clearTimeout(debounceTimer)
          debounceTimer = undefined
        }
        if (self.hasPendingRecord) {
          self.hasPendingRecord = false
          recordPending?.()
        }
      },
      stopTrackingUndo() {
        self.notTrackingUndo = true
      },
      resumeTrackingUndo() {
        self.notTrackingUndo = false
      },
      addUndoState(snapshot: unknown, change: HistoryChange = {}) {
        pendingViewportOnly = true
        if (self.notTrackingUndo) {
          return
        }
        const current = self.changes[self.undoIdx]
        const ran = targetStore?.launchesFailed ? undefined : replay
        replay = change.launching?.length ? ran : undefined
        if (
          !change.step &&
          current?.launching?.length &&
          onlyLaunchesChanged(
            self.history[self.undoIdx],
            snapshot,
            current.launching,
            ran,
          )
        ) {
          self.history[self.undoIdx] = snapshot
          self.changes[self.undoIdx] = {
            ...current,
            viewportOnly: false,
            launching: change.launching,
          }
          return
        }
        self.history.splice(self.undoIdx + 1)
        self.changes.splice(self.undoIdx + 1)
        self.history.push(snapshot)
        self.changes.push(change)
        if (self.history.length > MAX_HISTORY_LENGTH) {
          // The oldest pan or zoom, so that looking around does not push a
          // closed track out of reach; the oldest entry where there is none.
          // Never the last, which is the current state.
          const oldestMove = self.changes
            .slice(0, -1)
            .findIndex(c => c.viewportOnly)
          const evicted = Math.max(0, oldestMove)
          self.history.splice(evicted, 1)
          self.changes.splice(evicted, 1)
        }
        self.undoIdx = self.history.length - 1
      },
      /**
       * Make `step`'s change now, as one history entry of its own, whose undo
       * and redo replay the step before applying the target's snapshot.
       */
      record(step: HistoryStep) {
        this.flushPendingRecord()
        step.redo()
        if (targetStore) {
          if (debounceTimer) {
            clearTimeout(debounceTimer)
            debounceTimer = undefined
          }
          self.hasPendingRecord = false
          this.addUndoState(getSnapshot(targetStore), {
            step,
            launching: targetStore.launchingViewIds,
          })
        }
      },
      /**
       * Make `write` part of the state the history already holds, or of the
       * edit about to be recorded, and never an entry of its own.
       */
      amend(write: () => void) {
        // an edit the reader made still gets an entry, which `write` then joins
        targetStore?.savePendingTrackEdits?.()
        const joinsPending = self.hasPendingRecord
        skipNextUndoState = !joinsPending
        // a pan the write joins is still only a pan
        const viewportOnly = pendingViewportOnly
        try {
          write()
          targetStore?.savePendingTrackEdits?.()
        } finally {
          skipNextUndoState = false
          pendingViewportOnly = viewportOnly
        }
        if (
          targetStore &&
          !joinsPending &&
          !self.notTrackingUndo &&
          self.undoIdx >= 0
        ) {
          self.history[self.undoIdx] = getSnapshot(targetStore)
        }
      },

      beforeDestroy() {
        // initialize() only runs once a session exists, so a root torn down
        // before that (a failed boot, a test) has no disposer to call
        snapshotDisposer?.()
        if (debounceTimer) {
          clearTimeout(debounceTimer)
        }
      },
      /**
       * Start recording history for the target store. Runs again whenever the
       * root replaces the session node, so it must be idempotent: it disposes
       * the previous registration and resets the history, because `history` is
       * volatile while `undoIdx` is a persisted prop, and old session snapshots
       * kept would let undo apply them to the new session.
       */
      initialize() {
        targetStore = self.targetPath
          ? resolvePath(self, self.targetPath)
          : getEnv(self).targetStore

        if (!targetStore) {
          throw new Error(
            'Failed to find target store for TimeTraveller. Please provide `targetPath` property, or a `targetStore` in the environment',
          )
        }

        snapshotDisposer?.()
        if (debounceTimer) {
          clearTimeout(debounceTimer)
          debounceTimer = undefined
        }
        skipNextUndoState = false
        replay = undefined
        self.history = []
        self.changes = []
        self.undoIdx = -1
        self.hasPendingRecord = false

        // read the target's current state rather than a snapshot captured per
        // change: any change inside the debounce window re-times it, so when it
        // does fire the two agree
        const record = () => {
          this.setHasPendingRecord(false)
          if (targetStore) {
            this.addUndoState(getSnapshot(targetStore), {
              viewportOnly: pendingViewportOnly,
              launching: targetStore.launchingViewIds,
            })
          }
        }
        recordPending = record

        // onPatch, not onSnapshot: this only needs to know *that* the target
        // changed, and the snapshot is taken once per debounce window below.
        // onSnapshot would serialize the whole target on every single change to
        // hand the callback a snapshot we then throw away — debouncing the
        // handler does not debounce that, because MST has to build the snapshot
        // to call the handler at all. Measured on a LinearGenomeView drag, this
        // was the only listener in the app firing every frame, re-serializing
        // the entire session ~120 times per second to record it ~3 times.
        // Patches fire synchronously on the same changes, so the flag handling
        // below keeps its original ordering.
        snapshotDisposer = onPatch(targetStore, ({ path }) => {
          if (self.notTrackingUndo || path === '/focusedViewId') {
            return
          }

          // undo/redo raises this flag around its applySnapshot, so the state
          // it applies is never recorded as an undoable action of its own.
          // Cancel any debounce still pending from the change being undone
          // while we're here. The flag is lowered by undo/redo once
          // applySnapshot has returned, NOT on the first patch: applySnapshot
          // emits one patch per changed leaf, so lowering it here left every
          // patch after the first to schedule a recording of the undone state —
          // which truncated the forward history (redo went dead) and re-pushed
          // the state just restored, so the next undo landed on it again and
          // appeared to do nothing.
          if (skipNextUndoState) {
            if (debounceTimer) {
              clearTimeout(debounceTimer)
              debounceTimer = undefined
            }
            this.setHasPendingRecord(false)
            return
          }

          pendingViewportOnly &&= isViewportPatch(path)
          if (!self.hasPendingRecord) {
            this.setHasPendingRecord(true)
          }
          armRecording(record)
        })

        this.addUndoState(getSnapshot(targetStore), {
          launching: targetStore.launchingViewIds,
        })
      },
      undo() {
        this.flushPendingRecord()
        if (self.undoIdx <= 0) {
          return
        }
        const step = self.changes[self.undoIdx]?.step
        self.undoIdx--
        applyHistoryState(self.undoIdx, step?.undo)
      },
      redo() {
        this.flushPendingRecord()
        if (self.undoIdx >= self.history.length - 1) {
          return
        }
        self.undoIdx++
        applyHistoryState(self.undoIdx, self.changes[self.undoIdx]?.step?.redo)
      },
    }
  })

function isTimeTraveller(
  thing: unknown,
): thing is Instance<typeof TimeTraveller> {
  return isStateTreeNode(thing) && getType(thing) === TimeTraveller
}

function historyOf(root: object) {
  const history = 'history' in root ? root.history : undefined
  return isTimeTraveller(history) ? history : undefined
}

/**
 * Make `step`'s change, recorded as one undoable entry when `root` keeps a
 * history; a root without one (the embedded products) just makes it.
 */
export function recordStep(root: object, step: HistoryStep) {
  const history = historyOf(root)
  if (history) {
    history.record(step)
  } else {
    step.redo()
  }
}

/**
 * Make a write that is no edit of the reader's part of the state the history
 * holds, or only make it where `node`'s root keeps none.
 */
export function joinStep(node: IAnyStateTreeNode, write: () => void) {
  const history = historyOf(getRoot(node))
  if (history) {
    history.amend(write)
  } else {
    write()
  }
}

/**
 * {@link joinStep} for a write `node`, a display, decides on by itself, from the
 * data it loaded. As an entry of its own it would be an undo the display
 * answers by writing it again, which no undo gets past.
 *
 * Nothing is written for a display in a view undo has just taken out
 * ({@link isInSession}): it sees its choice undone and would make it again.
 */
export function amendStep(node: IAnyStateTreeNode, write: () => void) {
  if (isInSession(node)) {
    joinStep(node, write)
  }
}

export default TimeTraveller
