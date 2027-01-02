import { isFeature } from '@jbrowse/core/util'
import { getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import { autorun, untracked } from 'mobx'

import { getShareableSessionSnapshot } from './Session/shareableSnapshot.ts'

import type { SessionSnapshot } from './sessionUrl.ts'
import type { AbstractSessionModel } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// The JS -> host read-backs of a running embedded product, for a host that
// keeps its state somewhere other than this page: a notebook kernel, an R
// session, a server. MST's own patch stream is the wrong tool for them — it
// fires per pointer event during a drag — so each such host wrote this itself,
// and they got the same two things wrong. Shared here for the same reason as
// toPluginLoadRecord: every embedded controller needs it, and the ways to get
// it wrong stay invisible until a specific combination shows up.

// The root and its views are duck-typed rather than imported, so every
// product's root satisfies one shape.
interface ObservedView {
  id?: string
  coarseVisibleLocStrings?: string
  views?: { coarseVisibleLocStrings?: string }[]
}

export interface ObservedSession {
  name: string
  views: ObservedView[]
  selection?: unknown
  selectionTrackId?: string
  savePendingTrackEdits?: () => void
}

// `session` is a `types.maybe` on every root model, so this is the shape a
// controller actually holds
export interface ObservedRoot {
  session?: ObservedSession
}

/** where one view is looking: a locstring, or one per panel for a comparative view */
export type ViewLocation = string | string[] | undefined

export interface SessionObservers {
  /** fires with every view's visible region, once a pan or zoom settles */
  onLocationChange?: (locations: ViewLocation[]) => void
  /**
   * fires with the serialized feature when one is selected in any view, and
   * the trackId it was selected from: a feature's id is unique only within
   * its track
   */
  onFeatureSelect?: (feature: unknown, trackId: string | undefined) => void
  /**
   * fires with the session as plain JSON, in the shape the `session` option
   * takes, so storing the value saves the user's work and passing it back
   * restores it. Fires once as the app opens, then after any change a saved
   * session keeps, at most every 400ms, and with a change still waiting when
   * the page or the app closes
   */
  onSessionChange?: (session: SessionSnapshot) => void
}

/**
 * The live session as a plain JSON snapshot, ready to hand straight back as a
 * product's `session` option (or its controller's `setSession`). The
 * uncompressed twin of `encodeSession`, for hosts that move JSON rather than
 * URLs — a notebook kernel, an R session, a "save this layout" button.
 *
 * Not a plain `getSnapshot`, which leaves out a track edit still waiting to be
 * saved.
 */
export function getSessionSnapshot(session: ObservedSession): SessionSnapshot {
  // `name` is restated rather than the whole thing cast: the bake returns an
  // open record, but the model guarantees the session has one
  return {
    ...getShareableSessionSnapshot(session as unknown as AbstractSessionModel),
    name: session.name,
  }
}

// A linear view reports its visible region as one coarseVisibleLocStrings
// string; a comparative view (synteny/dotplot) has no single string, so report
// one entry per panel instead.
function viewLocation(view: ObservedView): ViewLocation {
  return typeof view.coarseVisibleLocStrings === 'string'
    ? view.coarseVisibleLocStrings || undefined
    : view.views
        ?.map(v => v.coarseVisibleLocStrings)
        .filter(loc => loc !== undefined)
}

// as often as jbrowse-web autosaves
const SESSION_REPORT_DELAY_MS = 400

function snapshotOf(session: ObservedSession) {
  return getSnapshot<unknown>(session as ObservedSession & IStateTreeNode)
}

/**
 * Wire the read-backs a host asked for, returning one disposer for all of them.
 */
export function observeSession(
  root: ObservedRoot,
  { onLocationChange, onFeatureSelect, onSessionChange }: SessionObservers,
) {
  const disposers: (() => void)[] = []

  // `session` is read inside each autorun and never captured: setSession
  // replaces the whole node (`self.session = cast(...)` in BaseRootModel), so a
  // captured one is a dead MST node the moment a session is restored, and the
  // read-back would go silent for the rest of the product's life.
  if (onLocationChange) {
    disposers.push(
      autorun(() => {
        const { session } = root
        if (session) {
          const locations = session.views.map(viewLocation)
          // eslint-disable-next-line no-restricted-syntax -- effect input: the locations are the trigger, and what the host's callback reads is not
          untracked(() => {
            onLocationChange(locations)
          })
        }
      }),
    )
  }

  if (onSessionChange) {
    let reported: unknown
    const report = () => {
      const { session } = root
      // MST hands back the same snapshot object until something changes
      if (session && snapshotOf(session) !== reported) {
        // eslint-disable-next-line no-restricted-syntax -- effect input: the session's snapshot is the trigger, and what the host's callback reads is not
        untracked(() => {
          const snapshot = getSessionSnapshot(session)
          // read again, since taking the snapshot saves pending track edits
          reported = snapshotOf(session)
          onSessionChange(snapshot)
        })
      }
    }
    // A track edit still waiting is not in the snapshot `report` compares. A
    // callback that throws (storage over its quota) must not stop the teardown
    // this runs inside.
    const lastReport = () => {
      try {
        root.session?.savePendingTrackEdits?.()
        report()
      } catch (e) {
        console.error(e)
      }
    }
    const stop = autorun(report, { delay: SESSION_REPORT_DELAY_MS })
    window.addEventListener('pagehide', lastReport)
    disposers.push(() => {
      stop()
      window.removeEventListener('pagehide', lastReport)
      if (isAlive(root)) {
        lastReport()
      }
    })
  }

  if (onFeatureSelect) {
    disposers.push(
      autorun(() => {
        const { selection, selectionTrackId } = root.session ?? {}
        if (isFeature(selection)) {
          // eslint-disable-next-line no-restricted-syntax -- effect input: the host's callback reads what it likes, the selection is the trigger
          untracked(() => {
            onFeatureSelect(selection.toJSON(), selectionTrackId)
          })
        }
      }),
    )
  }

  return () => {
    for (const dispose of disposers) {
      dispose()
    }
  }
}
