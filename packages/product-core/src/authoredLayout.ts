import { isPlainObject } from '@jbrowse/core/util'
import { createElementId } from '@jbrowse/core/util/types/mst'

/** A `layout` in a session spec's shape, and the ids of the views it counts */
export interface AuthoredLayout {
  layout: Record<string, unknown>
  viewIds: string[][]
}

interface SessionArrangingLayouts {
  arrangeAuthoredLayout: (
    layout: AuthoredLayout['layout'],
    viewIds: string[][],
  ) => void
}

/**
 * Takes a hand-written `layout` out of a session snapshot, to be applied once
 * the views are open. Every node of a saved layout has an `id` and no node of a
 * spec's does. The views are given ids here, before any is dropped, since the
 * layout names them by position.
 */
export function takeAuthoredLayout(snapshot: Record<string, unknown>): {
  snapshot: Record<string, unknown>
  authoredLayout?: AuthoredLayout
} {
  const { layout, ...rest } = snapshot
  if (!isPlainObject(layout) || 'id' in layout) {
    return { snapshot }
  }
  const views = (
    Array.isArray(rest.views) ? (rest.views as unknown[]) : []
  ).map(view =>
    isPlainObject(view) ? { id: createElementId(), ...view } : view,
  )
  return {
    snapshot: { ...rest, views },
    authoredLayout: {
      layout,
      viewIds: views.map(view =>
        isPlainObject(view) && typeof view.id === 'string' ? [view.id] : [],
      ),
    },
  }
}

export function openAuthoredLayout(
  session: object,
  { layout, viewIds }: AuthoredLayout,
) {
  if (arrangesLayouts(session)) {
    session.arrangeAuthoredLayout(layout, viewIds)
  }
}

function arrangesLayouts(session: object): session is SessionArrangingLayouts {
  return 'arrangeAuthoredLayout' in session
}
