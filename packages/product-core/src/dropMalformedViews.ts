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

/**
 * Takes the views this session type refuses out of a snapshot that failed to
 * load, so one bad value costs its own view and not the session.
 *
 * Returns undefined when that would not help: no view is refused, so something
 * else failed, or every view is. An autosave would write a session emptied that
 * way over the stored one, which is still whole while the load fails.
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
  const removed: string[] = []
  for (const view of snapshot.views as unknown[]) {
    const reason = refusal(view, viewType)
    if (reason === undefined) {
      kept.push(view)
    } else {
      const type = isPlainObject(view) ? view.type : undefined
      removed.push(`${typeof type === 'string' ? type : 'unknown'} (${reason})`)
    }
  }
  return kept.length > 0 && removed.length > 0
    ? {
        snapshot: { ...snapshot, views: kept },
        message: `Removed ${removed.length} view${removed.length > 1 ? 's' : ''} that could not be loaded: ${removed.join(', ')}`,
      }
    : undefined
}
