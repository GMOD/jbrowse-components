import {
  byLastUsedDesc,
  createAutosaveReporter,
  sessionLastUsed,
} from '@jbrowse/app-core'
import { getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import { getShareableSessionSnapshot } from '@jbrowse/product-core'
import { autorun } from 'mobx'

import { configKey } from '../resolveConfigPath.ts'
import { getSessionDB } from '../sessionDB.ts'
import { deleteSessionRows, upsertSessionRows } from '../sessionDbOps.ts'
import {
  claimSessionId,
  releaseSessionIdsExcept,
  sessionIdsHeldElsewhere,
} from '../sessionLock.ts'

import type { SessionDBHandle } from '../sessionDbOps.ts'
import type { Session, SessionMetadata } from '../types.ts'
import type { WebRootModel } from './rootModel.ts'
import type { IStateTreeNode, IType } from '@jbrowse/mobx-state-tree'

// Autosaves accumulate in IndexedDB forever otherwise: every distinct session
// leaves a full snapshot behind, eventually risking the storage quota. Keep all
// favorites plus the most recent non-favorites; the active session is never
// pruned.
const MAX_AUTOSAVED_SESSIONS = 100
const UNEDITED_SESSION_LIFETIME_MS = 24 * 60 * 60 * 1000

/**
 * Which autosaved sessions the pruner deletes: everything past the newest
 * MAX_AUTOSAVED_SESSIONS edited non-favorites, and unedited rows more than a
 * day old. Favorites and the open session are never candidates, whatever their
 * age.
 *
 * Split out from pruneOldSessions rather than left inline because this is the
 * one decision here that destroys a user's work when it is wrong, and it is
 * also the only part testable without an IndexedDB — jsdom has none, so the
 * transaction code around it never runs under jest at all.
 */
export function staleSessionIds(
  metadata: SessionMetadata[],
  activeId: string | undefined,
  now = Date.now(),
) {
  const candidates = metadata.filter(m => !m.favorite && m.id !== activeId)
  // an unedited row is listed nowhere and only serves its local- URL to
  // another tab, which a day covers
  const unedited = candidates.filter(
    m =>
      m.edited === false &&
      now - +sessionLastUsed(m) > UNEDITED_SESSION_LIFETIME_MS,
  )
  const overCap = candidates
    .filter(m => m.edited !== false)
    .sort(byLastUsedDesc)
    .slice(MAX_AUTOSAVED_SESSIONS)
  return [...unedited, ...overCap].map(m => m.id)
}

async function pruneOldSessions(
  sessionDB: SessionDBHandle,
  activeId: string | undefined,
) {
  const metadata = await sessionDB.getAll('metadata')
  const stale = staleSessionIds(metadata, activeId)
  // another tab's open session, whose local- URL would stop resolving until
  // that tab next writes it
  const elsewhere = await sessionIdsHeldElsewhere(stale)
  await deleteSessionRows(
    sessionDB,
    stale.filter(id => !elsewhere.has(id)),
  )
}

interface SnapshotWrite {
  snap: unknown
  takenAt: Date
  edited: boolean
  landed: boolean
}

// Per session node, its latest snapshot write. MST hands back the same snapshot
// object until something changes, so identity is the test.
const snapshotWrites = new WeakMap<object, SnapshotWrite>()

/**
 * Has the first write of a session the user asked for, and not a page load,
 * mark its row edited, so that it is listed and kept though nothing in it has
 * changed.
 */
export function markSessionEdited(session: object) {
  snapshotWrites.set(session, {
    snap: undefined,
    takenAt: new Date(),
    edited: true,
    landed: false,
  })
}

/**
 * Writes a session's snapshot and its metadata row to the autosave database,
 * and returns the row that landed — or undefined, writing nothing, when the
 * snapshot is the one last written and that write landed.
 *
 * The first write of a session node is of the state it booted in, and marks a
 * new row unedited: the recent lists leave it out and the pruner clears it, but
 * its `local-` URL still resolves in another tab meanwhile. Any later write is
 * of a change, and marks the row edited for good — including a launch that
 * lands after the first tick, which a "views settled" gate could not exclude
 * without hiding real edits
 * (ideas/ready/a-slow-launch-lists-an-untouched-session.md).
 *
 * A snapshot counts as written only once its write lands, so the next attempt
 * retries a failed one (an exceeded quota) rather than skipping it as saved —
 * above all the flush a session switch makes, which has to throw to stop it.
 *
 * The point of the helper is the *synchronous head*: id, name and the snapshot
 * are read before anything is awaited. That is what keeps the autosave autorun
 * tracking them (an MST action or a read past an await runs untracked — see the
 * MST notes in CLAUDE.md), and what keeps the async tail from touching a node
 * that may have been destroyed in the meantime. Both the autorun and the flush
 * activateSession does on its way out go through it.
 */
export async function saveSessionSnapshot(
  // IStateTreeNode, never IAnyStateTreeNode — the latter resolves to `any` and
  // would stop checking that a caller passed something with an id and a name
  session: IStateTreeNode<IType<any, Session, any>> & {
    id: string
    name: string
  },
  configPath: string | undefined,
) {
  const { id, name } = session
  const snap = getSnapshot<Session>(session)
  const takenAt = new Date()
  const prev = snapshotWrites.get(session)
  if (prev?.snap === snap && prev.landed) {
    return undefined
  }
  const edited = prev?.snap === snap ? prev.edited : prev !== undefined
  const write = { snap, takenAt, edited, landed: false }
  snapshotWrites.set(session, write)
  const db = await getSessionDB()
  if (db) {
    const meta = await upsertSessionRows(db, snap, {
      id,
      name,
      configPath: configKey(configPath),
      edited,
      takenAt,
    })
    write.landed = true
    return meta
  }
  return undefined
}

// Reads the saved-session list, prunes it, and mirrors session changes and
// their metadata into IndexedDB on each session edit (throttled to 400ms).
// Pruning is housekeeping, so its failure is logged and autosave starts anyway.
export async function setupSessionDB(self: WebRootModel) {
  const db = await getSessionDB().catch((e: unknown) => {
    reportListFailure(self, e)
    return undefined
  })
  // a plugin-install rebuild can destroy this root while these awaits are in
  // flight, and a disposer added to a dead node never runs, so an autorun
  // installed then would write a destroyed session's snapshot for the life of
  // the tab
  if (db && isAlive(self)) {
    await pruneOldSessions(db, self.session?.id).catch((e: unknown) => {
      console.error(e)
    })
    await self.fetchSessionMetadata().catch((e: unknown) => {
      reportListFailure(self, e)
    })
    if (isAlive(self)) {
      setupMetadataRefresh(self)
      setupIndexedDBAutosave(self)
      setupThumbnailCapture(self)
    }
  }
}

// The list stays `undefined` otherwise, which every reader takes to mean "still
// opening", so the session manager would show its loading message for the life
// of the tab rather than say there is nothing to show
function reportListFailure(self: WebRootModel, e: unknown) {
  console.error(e)
  if (isAlive(self)) {
    self.setSavedSessionMetadata([])
    self.session?.notifyError(`${e}`, e)
  }
}

// The list is read once and then follows only this tab's own writes, so it is
// re-read on return from another tab that may have saved sessions
function setupMetadataRefresh(self: WebRootModel) {
  const refresh = () => {
    if (isAlive(self)) {
      self.fetchSessionMetadata().catch((e: unknown) => {
        console.error(e)
      })
    }
  }
  window.addEventListener('focus', refresh)
  self.addDetachDisposer(() => {
    window.removeEventListener('focus', refresh)
  })
}

function setupIndexedDBAutosave(self: WebRootModel) {
  const autosaveReporter = createAutosaveReporter()
  // addDetachDisposer rather than addDisposer: this writes to IndexedDB, so it
  // has to stop when the React host detaches, a task ahead of the destroy an
  // addDisposer would wait for (rootModel's `detach`).
  self.addDetachDisposer(
    autorun(
      async () => {
        const { session } = self
        if (session) {
          try {
            // careful not to access self.savedSessionMetadata in the tracked
            // head of this autorun, or else it can create an infinite loop —
            // the list this writes is the list it would be observing.
            // (upsertSessionMetadata below reads it, but from inside an MST
            // action past an await, so neither is tracked.) saveSessionSnapshot
            // does its reads synchronously, which is what keeps them tracked.
            const meta = await saveSessionSnapshot(session, self.configPath)
            if (meta && isAlive(self)) {
              // the one row that changed is the one we just wrote, so merge it
              // in rather than re-reading every session's metadata on each
              // autosave tick (see upsertSessionMetadata)
              self.upsertSessionMetadata(meta)
              if (isAlive(session)) {
                autosaveReporter.saved(session)
              }
            }
          } catch (e) {
            console.error(e)
            if (isAlive(session)) {
              autosaveReporter.failed(session, e)
            }
          }
        }
      },
      { delay: 400 },
    ),
  )
}

// An export blocks the main thread for hundreds of milliseconds, so a picture is
// taken only while the tab is hidden, where no frame can stutter
function setupThumbnailCapture(self: WebRootModel) {
  const onHidden = () => {
    if (document.visibilityState === 'hidden' && isAlive(self)) {
      void self.captureSessionThumbnail()
    }
  }
  document.addEventListener('visibilitychange', onHidden)
  self.addDetachDisposer(() => {
    document.removeEventListener('visibilitychange', onHidden)
  })
}

// The one place the session snapshot is written. Takes the snapshot rather than
// the session so each caller does its own getSnapshot — which is what keeps the
// autorun below tracking it (see the MST notes in CLAUDE.md).
//
// `createdAt` is when the session was last seen to change, as the database row's
// `updatedAt` is, so the next load can tell which of the two is newer. `unsaved`
// says the row never got this state, so a newer row does not hold it either, and
// `configPath` is for the session no row was ever written for.
function writeSessionSnapshot(
  sessionSnap: unknown,
  configPath: string | undefined,
  { createdAt, unsaved }: { createdAt: Date; unsaved?: boolean },
) {
  sessionStorage.setItem(
    'current',
    JSON.stringify({
      session: sessionSnap,
      createdAt,
      configPath: configKey(configPath),
      unsaved,
    }),
  )
}

// Holds the tab's lock on whichever session is open (sessionLock.ts). Not
// released at teardown: a plugin-install rebuild keeps the same session id,
// and the browser releases every lock when the page goes.
export function setupSessionLock(self: WebRootModel) {
  self.addDetachDisposer(
    autorun(() => {
      const id = self.session?.id
      if (id) {
        void claimSessionId(id).then(() => {
          if (isAlive(self)) {
            releaseSessionIdsExcept(self.session?.id)
          }
        })
      }
    }),
  )
}

// The autorun below is throttled, so the snapshot on disk trails the session by
// up to that delay and a tab closed inside the window loses the difference.
// Writing once more on the way out means the delay only trades write frequency
// against staleness-while-running, never against what a reload restores — so it
// can be tuned for cost alone.
//
// Safe to do synchronously here, which is why this is worth doing at all:
// sessionStorage.setItem is synchronous, so unlike an async save there is nothing
// to await and no way to wedge the unload. Errors are swallowed rather than
// reported — the page is going away, and a quota failure has already been
// surfaced by the autorun.
function setupUnloadFlush(self: WebRootModel) {
  const flush = () => {
    const { session } = self
    // isAlive because reading a destroyed node's props throws, and throwing out
    // of an unload handler is a bad way to find out
    if (session && isAlive(self)) {
      try {
        session.savePendingTrackEdits()
        const snap = getSnapshot(session)
        const write = snapshotWrites.get(session)
        const saved = write?.landed && write.snap === snap
        writeSessionSnapshot(snap, self.configPath, {
          createdAt: saved ? write.takenAt : new Date(),
          unsaved: !saved,
        })
      } catch {
        // nothing useful left to do with it
      }
    }
  }
  window.addEventListener('beforeunload', flush)
  self.addDetachDisposer(() => {
    window.removeEventListener('beforeunload', flush)
  })
}

// Mirrors the current session into sessionStorage on every change so a tab
// reload restores it. Also triggers reloadPluginManager when pluginsUpdated
// flips.
//
// The reload rides on this autorun, after the write, on purpose. The
// replacement app writes nothing until its plugins load, so a page refresh in
// that window restores whatever this wrote last; requested anywhere earlier,
// that is the session without the plugin just installed. The throttle also
// folds the plugin store's remove-then-add update into one reload.
//
// The reload is requested whether or not that write worked, and deliberately:
// what the replacement app restores from is the snapshot handed to the callback
// (reloadSessionLoader presets it as the new loader's sessionSource), not the
// sessionStorage copy. Requesting it inside the same try meant an exceeded
// quota — the failure the catch below exists for — silently ate the reload, so
// the plugin the user just installed never loaded and nothing said why.
export function setupSessionStorageAutosave(self: WebRootModel) {
  setupUnloadFlush(self)
  const autosaveReporter = createAutosaveReporter()
  // pluginsUpdated latches true and this rootModel lives on until the
  // replacement one mounts, so without this any session edit landing in that
  // window would request a second reload — off a loader that is already being
  // torn down. Kept local rather than clearing pluginsUpdated, which the
  // autorun observes and would re-trigger itself by writing.
  let reloadRequested = false
  // addDetachDisposer rather than addDisposer: this writes sessionStorage, and
  // a detached root that kept writing would overwrite the session its
  // replacement is restoring.
  self.addDetachDisposer(
    autorun(
      () => {
        if (self.session) {
          const s = self.session
          const sessionSnap = getSnapshot<Record<string, unknown>>(s)
          try {
            writeSessionSnapshot(sessionSnap, self.configPath, {
              createdAt: new Date(),
            })
            autosaveReporter.saved(s)
          } catch (e) {
            console.error(e)
            const msg = `${e}`
            autosaveReporter.failed(
              s,
              e,
              msg.includes('quota')
                ? 'Unable to auto-save session, exceeded sessionStorage quota. This may be because a very large feature was stored in session'
                : msg,
            )
          }
          if (self.pluginsUpdated && !reloadRequested) {
            reloadRequested = true
            self.reloadPluginManagerCallback(
              structuredClone(
                getSnapshot<Record<string, unknown>>(self.jbrowse),
              ),
              getShareableSessionSnapshot(s),
              { configIsLive: true },
            )
          }
        }
      },
      { delay: 400 },
    ),
  )
}
