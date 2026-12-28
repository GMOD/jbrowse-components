import { isPlainObject } from '@jbrowse/core/util'
import {
  asArrayType,
  asModelType,
  getPropertyMembers,
  unwrapType,
} from '@jbrowse/mobx-state-tree'

import type { IAnyType } from '@jbrowse/mobx-state-tree'

const MAX_VALUE_LENGTH = 60

function viewTypeOf(sessionModelType: IAnyType) {
  const model = asModelType(unwrapType(sessionModelType))
  const views = model && getPropertyMembers(model).properties.views
  return views && asArrayType(unwrapType(views))?.getChildType()
}

function shorten(text: string) {
  return text.length > MAX_VALUE_LENGTH
    ? `${text.slice(0, MAX_VALUE_LENGTH)}…`
    : text
}

/** Why the view type refuses this snapshot, or undefined when it accepts it. */
function refusal(view: unknown, viewType: IAnyType) {
  try {
    const errors = viewType.validate(view, [{ path: '', type: viewType }])
    if (errors.length === 0) {
      return undefined
    }
    const located = errors
      .map(({ context, value }) => ({
        path: context.flatMap(c => (c.path ? [c.path] : [])).join('/'),
        value: value as unknown,
      }))
      .find(e => e.path)
    return located
      ? `${located.path} ${
          located.value === undefined
            ? 'is missing'
            : `is ${shorten(JSON.stringify(located.value))}`
        }`
      : 'not a view'
  } catch (e) {
    // a member's preProcessSnapshot can refuse by throwing
    return shorten(`${e}`)
  }
}

// A view with each of its track lists replaced, those of a synteny view's panels
// and levels included.
function mapTrackLists(
  node: unknown,
  replace: (tracks: unknown[]) => unknown[],
): unknown {
  if (!isPlainObject(node)) {
    return node
  }
  const out = { ...node }
  if (Array.isArray(node.tracks)) {
    out.tracks = replace(node.tracks)
  }
  for (const key of ['views', 'levels']) {
    const children = node[key]
    if (Array.isArray(children)) {
      out[key] = children.map(child => mapTrackLists(child, replace))
    }
  }
  // an SV inspector's one nested view
  if ('circularView' in node) {
    out.circularView = mapTrackLists(node.circularView, replace)
  }
  return out
}

function trackLabel(track: unknown) {
  if (!isPlainObject(track)) {
    return 'unknown'
  }
  const { configuration, type } = track
  const id = isPlainObject(configuration)
    ? configuration.trackId
    : configuration
  return [id, type].find(name => typeof name === 'string') ?? 'unknown'
}

/**
 * A view without the tracks that make its type refuse it, and their names. Each
 * track is tried as the only one in the view, so the view's own type judges it.
 */
function withoutRefusedTracks(view: unknown, viewType: IAnyType) {
  const removed: string[] = []
  let keptTracks = 0
  const kept = mapTrackLists(view, tracks =>
    tracks.filter(track => {
      const alone = mapTrackLists(view, list =>
        list === tracks ? [track] : [],
      )
      const accepted = refusal(alone, viewType) === undefined
      if (accepted) {
        keptTracks++
      } else {
        removed.push(trackLabel(track))
      }
      return accepted
    }),
  )
  return { view: kept, removed, keptTracks }
}

function removedMessage(noun: string, removed: string[]) {
  return removed.length > 0
    ? [
        `Removed ${removed.length} ${noun}${removed.length > 1 ? 's' : ''} that could not be loaded: ${removed.join(', ')}`,
      ]
    : []
}

/**
 * Takes what this session type refuses out of a snapshot that failed to load,
 * so one bad value costs its own track, or its own view where the value is not
 * in a track, and not the session.
 *
 * Returns undefined when that would not help: nothing is refused, so something
 * else failed, or what is left is no whole view and no track. An autosave would
 * write a session emptied that way over the stored one, which is still whole
 * while the load fails.
 */
export function dropMalformedViews(
  snapshot: Record<string, unknown>,
  sessionModelType: IAnyType,
) {
  const viewType = viewTypeOf(sessionModelType)
  if (!viewType || !Array.isArray(snapshot.views)) {
    return undefined
  }
  const kept: unknown[] = []
  let worthOpening = false
  const removedViews: string[] = []
  const removedTracks: string[] = []
  for (const view of snapshot.views as unknown[]) {
    if (refusal(view, viewType) === undefined) {
      kept.push(view)
      worthOpening = true
      continue
    }
    const reason = refusal(
      mapTrackLists(view, () => []),
      viewType,
    )
    if (reason === undefined) {
      const repaired = withoutRefusedTracks(view, viewType)
      kept.push(repaired.view)
      worthOpening ||= repaired.keptTracks > 0
      removedTracks.push(...repaired.removed)
    } else {
      const type = isPlainObject(view) ? view.type : undefined
      removedViews.push(
        `${typeof type === 'string' ? type : 'unknown'} (${reason})`,
      )
    }
  }
  const messages = [
    ...removedMessage('view', removedViews),
    ...removedMessage('track', removedTracks),
  ]
  return worthOpening && messages.length > 0
    ? { snapshot: { ...snapshot, views: kept }, messages }
    : undefined
}
