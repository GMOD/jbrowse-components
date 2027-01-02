import { scheduleDetachedDestroy } from '@jbrowse/core/util'
import { detach, getSnapshot } from '@jbrowse/mobx-state-tree'

import { openAuthoredLayout, takeAuthoredLayout } from '../authoredLayout.ts'
import { dropMalformedViews } from '../dropMalformedViews.ts'
import { fitSessionViews } from '../fitSessionViews.ts'
import {
  describeUnbuildableNodes,
  pruneUnbuildableNodes,
} from '../pruneUnbuildableNodes.ts'
import { namedAsCopy } from '../sessionCopy.ts'
import { migrateSessionSnapshot } from '../sessionMigrations/index.ts'
import {
  dropUnloadableTracks,
  notifyLines,
  settleOpenTracks,
} from '../sessionUtils.ts'
import { dropConfigCopies } from './dropConfigCopies.ts'

import type { UnbuildableNode } from '../pruneUnbuildableNodes.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  AbstractSessionModel,
  JBrowseConfigModel,
} from '@jbrowse/core/util'
import type { IAnyStateTreeNode, IAnyType } from '@jbrowse/mobx-state-tree'

/**
 * A session snapshot made loadable by this build: its views in the shape this
 * session holds them (`fitSessionViews`), a hand-written layout set aside
 * (`takeAuthoredLayout`), retired display types remapped, and nodes whose
 * pluggable type no plugin registers dropped. The drop has to happen before the
 * assignment, because such a type is a union failure that fails the whole
 * session.
 */
export function prepareSessionSnapshot(
  snapshot: Record<string, unknown>,
  pluginManager: PluginManager,
  sessionModelType: IAnyType,
  configTracks?: readonly unknown[],
) {
  const fitted = fitSessionViews(snapshot, sessionModelType)
  const taken = takeAuthoredLayout(fitted.snapshot)
  pluginManager.assertSessionTypesLoaded(taken.snapshot)
  return {
    ...pruneUnbuildableNodes(
      migrateSessionSnapshot(taken.snapshot, pluginManager),
      pluginManager,
      sessionModelType,
      configTracks,
    ),
    leftOut: fitted.message,
    authoredLayout: taken.authoredLayout,
  }
}

/**
 * Tells the user what `prepareSessionSnapshot` dropped, then drops the open
 * tracks whose config can't hydrate, which only the built tree can show.
 */
export function reportDroppedNodes(
  session: Parameters<typeof dropUnloadableTracks>[0],
  prepared: PreparedReport,
) {
  notifyPrepared(session, prepared)
  dropUnloadableTracks(session)
}

interface PreparedReport {
  dropped: UnbuildableNode[]
  leftOut?: string
}

function notifyPrepared(
  session: Parameters<typeof dropUnloadableTracks>[0],
  { dropped, leftOut }: PreparedReport,
) {
  for (const message of [leftOut, describeUnbuildableNodes(dropped)]) {
    if (message) {
      session.notify?.(message, 'warning')
    }
  }
}

const ORIGINAL_KEPT = 'The original is kept, and this is a copy of it'
const ORIGINAL_LOST =
  'The original could not be saved, so this copy replaces it'

/**
 * Swaps a root's optional `session` slot for a snapshot. `assign` writes the
 * slot and returns what is now in it. If the new session throws, it is called
 * again without the tracks and views that are malformed, and with the old
 * session if that leaves nothing to load.
 *
 * A session that lost a track or a view reopens as a copy with its own id where
 * `keepOriginal` has a saved original to keep, or the first autosave would write
 * the loss over it.
 */
export function replaceSession({
  pluginManager,
  sessionModelType,
  jbrowse,
  oldSession,
  snapshot,
  assign,
  keepOriginal,
}: {
  pluginManager: PluginManager
  sessionModelType: IAnyType
  jbrowse: JBrowseConfigModel
  oldSession: IAnyStateTreeNode | undefined
  snapshot: Record<string, unknown> | undefined
  assign: (value: unknown) => AbstractSessionModel | undefined
  /** See `BaseRootModelFactory` */
  keepOriginal?: () => Promise<boolean> | undefined
}) {
  const prepared = snapshot
    ? prepareSessionSnapshot(
        snapshot,
        pluginManager,
        sessionModelType,
        jbrowse.tracks,
      )
    : undefined
  const incoming = prepared && dropConfigCopies(prepared.snapshot, jbrowse)
  const assignLoadable = () => {
    try {
      return { session: assign(incoming), malformed: [] }
    } catch (error) {
      const rest = incoming && dropMalformedViews(incoming, sessionModelType)
      if (!rest) {
        throw error
      }
      console.error(error)
      return { session: assign(rest.snapshot), malformed: rest.messages }
    }
  }
  // Detach first: assigning over it would destroy it inside this action, and
  // MobX runs the action's pending reactions afterwards, against the nodes it
  // just killed. ADR-069.
  if (oldSession) {
    detach(oldSession)
  }
  // The assignment is inside the try because it typechecks: a registered type
  // carrying a malformed prop is a throw the prune does not and cannot
  // pre-empt, and the detach above has already emptied the slot. MST does not
  // roll an action back, so without this the root would be left with no
  // session at all and the old tree detached-and-alive forever.
  try {
    const { session, malformed } = assignLoadable()
    if (session && prepared) {
      const open = settleLoad(session, malformed, assign, keepOriginal)
      notifyPrepared(open, prepared)
      if (prepared.authoredLayout) {
        openAuthoredLayout(open, prepared.authoredLayout)
      }
    }
  } catch (error) {
    // the one path where the old session goes on being the live one, so no
    // destroy is scheduled for it
    assign(oldSession)
    throw error
  }
  // `beforeDestroy` is a plugin-facing contract, and a detached session left
  // alive forever would skip it, so it is destroyed once React lets go. ADR-069
  if (oldSession) {
    scheduleDetachedDestroy(oldSession)
  }
}

/** Reports what a load removed, and returns the session it leaves open */
function settleLoad(
  session: AbstractSessionModel,
  malformed: string[],
  assign: (value: unknown) => AbstractSessionModel | undefined,
  keepOriginal: (() => Promise<boolean> | undefined) | undefined,
) {
  const { removed, reopened } = settleOpenTracks(session)
  const lost = removed ? [...malformed, removed] : malformed
  const keeping = lost.length > 0 ? keepOriginal?.() : undefined
  if (keeping) {
    const { id: _id, ...rest } = getSnapshot<Record<string, unknown>>(session)
    // assigned over, not detached first: nothing outside has seen this session,
    // and its own first reactions would run without the root they read
    const copy = assign(namedAsCopy(rest)) ?? session
    void keeping.then(kept => {
      notifyLines(copy, [
        ...lost,
        kept ? ORIGINAL_KEPT : ORIGINAL_LOST,
        reopened,
      ])
    })
    return copy
  }
  notifyLines(session, [...lost, reopened])
  return session
}
