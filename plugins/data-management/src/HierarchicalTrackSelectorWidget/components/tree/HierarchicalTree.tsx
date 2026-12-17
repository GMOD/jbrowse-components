import { useLayoutEffect, useRef, useState } from 'react'

import DelegatedTooltip from '@jbrowse/core/ui/DelegatedTooltip'
import { useSearchHighlight } from '@jbrowse/core/ui/useSearchHighlight'
import { getSession } from '@jbrowse/core/util'
import { highlightPatterns } from '@jbrowse/core/util/searchText'
import { observer } from 'mobx-react'

import { getAllTrackNodes } from '../../util.ts'
import TreeItem from './TreeItem.tsx'

import type { HierarchicalTrackSelectorModel } from '../../model.ts'

// the tree as it was when a filter or list narrowed it
interface NarrowedFrom {
  scrollTop: number
  // compared by reference: turning a track on always makes a new array
  recentlyUsed: string[]
  trackContainer: HierarchicalTrackSelectorModel['trackContainer']
}

// a shown track's own row, or the deepest drawn category holding it when a
// collapsed or folder category hides that row
function findShownTrackRow(model: HierarchicalTrackSelectorModel, id: string) {
  const { rows, shownTrackIds } = model
  return shownTrackIds.has(id)
    ? (rows.find(({ item }) => item.type === 'track' && item.trackId === id) ??
        rows.findLast(
          ({ item }) =>
            item.type === 'category' &&
            getAllTrackNodes(item).some(t => t.trackId === id),
        ))
    : undefined
}

const HierarchicalTree = observer(function HierarchicalTree({
  height,
  model,
}: {
  height: number
  model: HierarchicalTrackSelectorModel
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  useSearchHighlight(
    containerRef,
    highlightPatterns(model.filterText),
    'jbrowse-tree-search',
  )
  const [scrollTop, setScrollTop] = useState(0)
  const { rows, treeHeight } = model
  // when the list shrinks (filter/collapse) the browser caps the real scrollTop
  // but may not fire a scroll event, leaving our state stale-high and rendering
  // a blank viewport until the next manual scroll. Written back into state
  // during render rather than only derived: the cap is what the DOM did, so
  // keeping the stale value would scroll the rendered window back down to it
  // when the list grows again, while the container is still at the top
  const maxScrollTop = Math.max(0, treeHeight - height)
  if (scrollTop > maxScrollTop) {
    setScrollTop(maxScrollTop)
  }
  const { startIndex, endIndex } = model.visibleRange(height, scrollTop)

  // Un-narrowing scrolls to the track last turned on while narrowed, else back
  // to the offset before it, which onScroll records since by this effect the
  // short list has capped the container's own
  const lastScrollTop = useRef(0)
  const narrowedFrom = useRef<NarrowedFrom>(undefined)
  const { filterActive, trackContainer } = model
  useLayoutEffect(() => {
    const el = containerRef.current
    const from = narrowedFrom.current
    if (filterActive) {
      // switching views reloads recentlyUsed, which turned nothing on
      if (!from || from.trackContainer !== trackContainer) {
        narrowedFrom.current = {
          scrollTop: from?.scrollTop ?? lastScrollTop.current,
          recentlyUsed: model.recentlyUsed,
          trackContainer,
        }
      }
    } else if (from && el) {
      narrowedFrom.current = undefined
      const id = model.recentlyUsed.at(-1)
      const row =
        id && model.recentlyUsed !== from.recentlyUsed
          ? findShownTrackRow(model, id)
          : undefined
      el.scrollTop = row ? row.top - height / 3 : from.scrollTop
      setScrollTop(el.scrollTop)
    }
  }, [filterActive, trackContainer, model, height])

  return (
    <div
      ref={containerRef}
      style={{ height, overflowY: 'auto' }}
      onScroll={e => {
        // the overscan means most scroll events don't change which rows are
        // mounted; only re-render when they cross out of the rendered window
        const next = e.currentTarget.scrollTop
        lastScrollTop.current = next
        const range = model.visibleRange(height, next)
        if (range.startIndex !== startIndex || range.endIndex !== endIndex) {
          setScrollTop(next)
        }
      }}
    >
      <div
        style={{
          height: treeHeight,
          width: '100%',
          position: 'relative',
        }}
      >
        {rows.slice(startIndex, endIndex + 1).map(row => (
          <TreeItem key={row.item.id} model={model} row={row} />
        ))}
      </div>
      <DelegatedTooltip
        containerRef={containerRef}
        placement={
          getSession(model).drawerPosition === 'left' ? 'right' : 'left'
        }
      />
    </div>
  )
})

export default HierarchicalTree
