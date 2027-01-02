import { isRegionRefused } from '@jbrowse/core/rpc/byteBudget'
import {
  getContainingTrack,
  getContainingView,
  getSession,
} from '@jbrowse/core/util/mstUtils'
import {
  getConfAssemblyNamesOrNone,
  onAssemblies,
} from '@jbrowse/core/util/tracks'
import { findParent } from '@jbrowse/mobx-state-tree'

import type { RegionHost } from './regionHost.ts'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'
import type { Region } from '@jbrowse/core/util'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The `RegionHost` a display reads regions, viewport and scale from: the
 * view's `regionHost` where it publishes one (the circular view's strip),
 * else the view. A display needing the linear genome view itself declares
 * its own `view` getter.
 */
export function containingHost(self: IStateTreeNode): RegionHost {
  const view = getContainingView(self)
  return (view.regionHost ?? view) as RegionHost
}

/**
 * The CSS width of a display's on-screen canvas, in px, which its
 * `renderState.canvasWidth` must match. `trackWidthPx`, not `view.width`: the
 * container insets the canvas by the 2px track outline, and a wider canvas is
 * clipped almost invisibly. Lint bans the underlying read outside this file.
 * SVG export overrides it with the shell's width (`LgvSvgBodyProps`).
 */
export function trackCanvasWidthPx(host: Pick<RegionHost, 'trackWidthPx'>) {
  return host.trackWidthPx
}

/**
 * Whether a block on `assemblyName` is on one of the containing track's
 * genomes. A view can show genomes the track lacks and keeps their blocks for
 * drawing, so a site fetching from a host list filters it through this. A track
 * naming no genome admits every block.
 */
export function onTrackAssembly(self: IStateTreeNode) {
  return onAssemblies(
    getConfAssemblyNamesOrNone(getContainingTrack(self).configuration),
    getSession(self).assemblyManager,
  )
}

/**
 * A dialog's scan of the values its display's features hold, over the regions
 * the render fetches, so the byte gate, which judges each region, refuses both
 * alike. One `scan` per genome of the track, since a request is about one,
 * their answers `merge`d, or the refusal where any was refused.
 */
export async function scanFetchedRegions<T, M>(
  self: IStateTreeNode,
  scan: (regions: Region[]) => Promise<T | RegionTooLargeResult>,
  merge: (answers: T[]) => M,
): Promise<M | RegionTooLargeResult> {
  const onTrack = onTrackAssembly(self)
  const byGenome = Map.groupBy(
    containingHost(self)
      .bufferedVisibleRegions.map(b => b.region)
      .filter(r => onTrack(r.assemblyName)),
    r => r.assemblyName,
  )
  const answers: T[] = []
  for (const answer of await Promise.all([...byGenome.values()].map(scan))) {
    if (isRegionRefused(answer)) {
      return answer
    }
    answers.push(answer)
  }
  return merge(answers)
}

/**
 * `RenderLifecycleMixin`'s `canRender` for every LGV display: wait until the
 * view is measured, since view geometry throws before then and the render
 * autorun would show that as a render-error banner.
 */
export function foundationCanRender(self: { host: { initialized: boolean } }) {
  return self.host.initialized
}

/**
 * Whether the display's host is a linear genome view, which a menu row moving
 * or splitting that view needs: a ring of the circular view has none.
 */
export function hostIsLinearView(self: IStateTreeNode) {
  return 'navTo' in containingHost(self)
}

/**
 * Whether a view this display sits in declares `readsJunctionRecords`, as the
 * breakpoint split view does.
 */
export function inJunctionReadingView(self: IStateTreeNode) {
  return !!findParent(
    self,
    node =>
      (node as { readsJunctionRecords?: unknown }).readsJunctionRecords ===
      true,
  )
}
