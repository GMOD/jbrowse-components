import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'

import { sourcesFromRegionData } from '../LinearWiggleDisplay/sourcesLogic.ts'
import { wiggleSharesPanel } from './wiggleColor.ts'

import type { Source } from '../util.ts'
import type { WiggleDataResult } from '@jbrowse/wiggle-core'

/** What {@link wiggleRowHookViews} reads: the fetched scores and the layout. */
export interface WiggleRowHookHost {
  rpcDataMap: ReadonlyMap<number, WiggleDataResult>
  /** Those of the adapter config held now; a static host has no others. */
  currentAdapterData?: ReadonlyMap<number, WiggleDataResult>
  rowsField: string
  discoveredRows: Source[]
}

/**
 * The `TreeSidebarMixin` hooks a wiggle display answers for its rows, which
 * the display and a static export install over the same row views.
 */
export function wiggleRowHookViews(self: WiggleRowHookHost) {
  // This list reaches `gpuProps()`, whose identity re-encodes every loaded
  // region, and a plain getter would hand out a fresh array on every region
  // arrival — `stableIdentityComputed` keeps the previous one while the row
  // metadata is unchanged, which is what a refetch of the same track
  // produces.
  const sources = stableIdentityComputed(() => {
    const current = self.currentAdapterData
    return sourcesFromRegionData(current?.size ? current : self.rpcDataMap)
  })
  return {
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the adapter's sources, discovered from
     * the loaded regions in adapter order. An edited adapter's take over as
     * the first region fetched from it lands.
     */
    get discoveredRows(): Source[] {
      return sources.get()
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: whether several plots share a box, one box
     * or a row per value of a source attribute, where only color tells the
     * sources apart. A lone plot has nothing to be told apart from and is
     * the pos/neg picture a quantitative track has always drawn.
     */
    get sharesPanel(): boolean {
      return wiggleSharesPanel(self.rowsField, self.discoveredRows.length)
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the row color key over a shared panel
     * lists subtracks.
     */
    get rowNoun(): string {
      return 'Subtrack'
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: the adapter lists its subtracks, so a
     * `rows.kept` name no subtrack has is named.
     */
    get rowsListedUpFront(): boolean {
      return true
    },
    /**
     * #getter
     * `TreeSidebarMixin`'s hook: on only with a row per source. An overlay
     * collapses every source onto one row and grouped rows hold several, so
     * a tree spreading its leaves over the full height would align to
     * nothing. A subtree filter
     * set in a row mode still applies and is still clearable from the track
     * menu.
     */
    get drawsTree(): boolean {
      return self.rowsField === 'source'
    },
  }
}
