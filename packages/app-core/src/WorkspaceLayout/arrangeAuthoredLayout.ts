import type { LayoutSpecNode } from './spec.ts'

// `layoutViews` is optional because an embedded product's session has no
// workspace. A plain session is assignable to this, so renaming the action
// without renaming it here compiles and declines every layout.
interface LayoutHost {
  layoutViews?: (spec: LayoutSpecNode) => string[]
  notify?: (message: string, level?: 'info') => void
  notifyError?: (message: string, error?: unknown) => void
}

// Resolve an authored layout's view indexes to ids before `applyLayoutSpec`
// counts them into `session.views`, which is a different list: an index names an
// entry of the document's `views`, and `createdViewIds[i]` is EVERY view the i-th entry created, in
// creation order. A connected ProteinView creates its genome view and then
// itself, and the index names both — stacked in one cell — where recording one
// id per entry left the structure unaddressable, in no cell, and the panel
// naming it empty. A string is a view id and passes through; a reference that
// resolves to nothing is dropped here after `unresolvedLayoutRefs` reported it.
function convertLayoutNode(
  node: LayoutSpecNode,
  createdViewIds: string[][],
  knownIds: Set<string>,
  pinnedIds: Set<string>,
): LayoutSpecNode {
  const { views, children, ...rest } = node
  return {
    ...rest,
    ...(views === undefined
      ? {}
      : {
          views: Array.isArray(views)
            ? views.flatMap(ref =>
                typeof ref === 'number'
                  ? (createdViewIds[ref] ?? []).filter(id => !pinnedIds.has(id))
                  : knownIds.has(ref)
                    ? [ref]
                    : [],
              )
            : views,
        }),
    ...(children === undefined
      ? {}
      : {
          children: Array.isArray(children)
            ? children.map(child =>
                convertLayoutNode(child, createdViewIds, knownIds, pinnedIds),
              )
            : children,
        }),
  }
}

// An index names every view its entry created, so the entry that opens a genome
// view beside its own puts BOTH in the cell naming it — which is the point, and
// is wrong the moment another cell names one of them by id. `{views:[0]}` next
// to `{views:['structure']}` is the obvious spelling of "genome left, structure
// right", and expanding the index blind seats the structure in both cells: two
// React trees and two GPU contexts for one model, which `resolveLayoutSpec` now
// refuses outright. An id stated by hand is the more specific statement, so it
// wins its view and the index gives it up.
function pinnedLayoutIds(
  node: LayoutSpecNode,
  knownIds: Set<string>,
): string[] {
  return [
    ...(Array.isArray(node.views)
      ? node.views.filter(
          (ref): ref is string => typeof ref === 'string' && knownIds.has(ref),
        )
      : []),
    ...(Array.isArray(node.children)
      ? node.children.flatMap(child => pinnedLayoutIds(child, knownIds))
      : []),
  ]
}

// A layout index is a position in the spec's `views` array, so one past the end
// (or negative) is an authoring slip that would otherwise silently drop that
// view from the layout, or, if every reference in a panel is bad, leave an
// empty panel with no clue why. An id names a view pinned with the spec's `id`
// key, so one nothing created is the same slip.
function unresolvedLayoutRefs(
  node: LayoutSpecNode,
  viewCount: number,
  knownIds: Set<string>,
): (number | string)[] {
  // Array-guarded rather than `?.`: a hand-written `views: 0` is non-nullish,
  // so `?.` does not short-circuit and `(0).filter` threw a raw TypeError out
  // of this validator — past `resolveLayoutSpec`, which has a real message for
  // that exact slip and never got to say it.
  return [
    ...(Array.isArray(node.views)
      ? node.views.filter(ref =>
          typeof ref === 'number'
            ? ref < 0 || ref >= viewCount
            : !knownIds.has(ref),
        )
      : []),
    ...(Array.isArray(node.children)
      ? node.children.flatMap(child =>
          unresolvedLayoutRefs(child, viewCount, knownIds),
        )
      : []),
  ]
}

// A `tabs` node shares one cell between its children, so a `size` on one of
// them describes nothing; it is the only stated size the layout drops.
function unsizeableLayoutNodes(layout: LayoutSpecNode): boolean {
  const children = Array.isArray(layout.children) ? layout.children : []
  const sizedTabsChild =
    layout.direction === 'tabs' && children.some(c => c.size !== undefined)
  return sizedTabsChild || children.some(unsizeableLayoutNodes)
}

// The other statement a `tabs` node cannot take literally, and the one that
// used to fail silently rather than partially: a tab holds a FLAT stack of
// views, so a container child has no split to become. Containers nest
// arbitrarily deep everywhere else — the docs say so — which is what makes one
// here easy to write. Its views are flattened into a single tab now; they used
// to be dropped from the layout, after which homing swept them into whichever
// tab happened to be showing, so the arrangement was wrong with nothing said.
function flattenedTabsContainers(layout: LayoutSpecNode): boolean {
  const children = Array.isArray(layout.children) ? layout.children : []
  const nestedTabsChild =
    layout.direction === 'tabs' && children.some(c => c.children !== undefined)
  return nestedTabsChild || children.some(flattenedTabsContainers)
}

/**
 * Arrange a session as a hand-written `layout` states, reporting what it cannot
 * place. A leaf's index counts into `createdViewIds`, the ids of the views each
 * entry of the document's `views` opened, empty for one that did not open.
 */
export function arrangeAuthoredLayout(
  session: LayoutHost,
  layout: LayoutSpecNode,
  createdViewIds: string[][],
) {
  // so a layout nothing can be made of costs the session its layout alone
  try {
    const knownIds = new Set(createdViewIds.flat())
    const bad = unresolvedLayoutRefs(layout, createdViewIds.length, knownIds)
    const badIndices = bad.filter(ref => typeof ref === 'number')
    const badIds = bad.filter(ref => typeof ref === 'string')
    if (badIndices.length) {
      session.notifyError?.(
        `Session layout references view index ${badIndices.join(', ')}, but the session was given ${createdViewIds.length} view(s).`,
      )
    }
    if (badIds.length) {
      session.notifyError?.(
        `Session layout references view id ${badIds.map(id => `"${id}"`).join(', ')}, but none of the session's views has that id (a view's "id" key pins it).`,
      )
    }
    if (unsizeableLayoutNodes(layout)) {
      session.notify?.(
        'Session layout: a "tabs" node shares one cell between its children rather than dividing the space, so the "size" on them was ignored. The rest of the layout is unaffected.',
        'info',
      )
    }
    if (flattenedTabsContainers(layout)) {
      session.notify?.(
        'Session layout: a "tabs" node gives each child one tab, and a tab holds a flat stack of views — so a container inside one was flattened into a single tab rather than splitting it. The rest of the layout is unaffected.',
        'info',
      )
    }
    if (session.layoutViews) {
      session.layoutViews(
        convertLayoutNode(
          layout,
          createdViewIds,
          knownIds,
          new Set(pinnedLayoutIds(layout, knownIds)),
        ),
      )
    } else {
      session.notifyError?.(
        'The session has a "layout", but this application does not support workspace layouts',
      )
    }
  } catch (e) {
    console.error(e)
    session.notifyError?.(`Session layout: ${e}`, e)
  }
}
