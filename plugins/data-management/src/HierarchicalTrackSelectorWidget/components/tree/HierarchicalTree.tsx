import { useLayoutEffect, useRef, useState } from 'react'

import DelegatedTooltip from '@jbrowse/core/ui/DelegatedTooltip'
import { useSearchHighlight } from '@jbrowse/core/ui/useSearchHighlight'
import { getSession } from '@jbrowse/core/util'
import { highlightPatterns } from '@jbrowse/core/util/searchText'
import { observer } from 'mobx-react'

import TreeItem from './TreeItem.tsx'

import type { HierarchicalTrackSelectorModel } from '../../model.ts'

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

  // Clearing a filter brings the full tree back, which would otherwise keep
  // the short list's offset. Scroll to the last track turned on while it was
  // narrowed, or else back to where the user was before. The offset is kept
  // from scroll events, since by this effect the shorter list has capped the
  // container's own. Show all records nothing in recentlyUsed, so a bulk show
  // does not anchor
  const lastScrollTop = useRef(0)
  const narrowedFrom = useRef<{ scrollTop: number; lastUsed?: string }>(
    undefined,
  )
  const { filterActive } = model
  useLayoutEffect(() => {
    const el = containerRef.current
    const from = narrowedFrom.current
    if (filterActive) {
      narrowedFrom.current ??= {
        scrollTop: lastScrollTop.current,
        lastUsed: model.recentlyUsed.at(-1),
      }
    } else if (from && el) {
      narrowedFrom.current = undefined
      const id = model.recentlyUsed.at(-1)
      const row =
        id !== from.lastUsed && id && model.shownTrackIds.has(id)
          ? model.rows.find(
              r => r.item.type === 'track' && r.item.trackId === id,
            )
          : undefined
      const target = Math.min(
        Math.max(0, model.treeHeight - height),
        Math.max(0, row ? row.top - height / 3 : from.scrollTop),
      )
      el.scrollTop = target
      lastScrollTop.current = target
      setScrollTop(target)
    }
  }, [filterActive, model, height])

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
