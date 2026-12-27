import { getSession, viewAssemblyNameFor } from '@jbrowse/core/util'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'

import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// Genomic x of a locus in the connector overlays' frame: bpToPx gives the
// absolute genome pixel, subtract the raw view.offsetPx for viewport-relative
// (0 = the view's left edge). The LD and matrix connector lines, ticks, and
// labels all go through this so they can't drift — an earlier bug had the LD
// connector on raw offsetPx and its labels on a clamped offsetAdj, misaligning
// them by |offsetPx| when scrolled left of genome start. The gap when
// offsetPx < 0 belongs to the frame (LD's viewTransform.viewOffsetX, the
// matrix's column origin), never clamped here; clamping would double-count it.
interface ViewLike {
  offsetPx: number
  bpToPx: (arg: {
    assemblyName?: string
    refName: string
    coord: number
  }) => { offsetPx: number } | undefined
}

/**
 * Returns undefined when the locus has no on-screen x at all — its refName
 * isn't among the view's displayed regions, e.g. the regions changed before a
 * refetch landed. Callers drop that line instead of pinning it to x=0.
 */
export function genomicViewportX(
  view: ViewLike,
  assembly: { getCanonicalRefName2: (refName: string) => string },
  refName: string,
  coord: number,
  assemblyName?: string,
) {
  const pos = view.bpToPx({
    assemblyName,
    refName: assembly.getCanonicalRefName2(refName),
    coord,
  })
  return pos === undefined ? undefined : pos.offsetPx - view.offsetPx
}

interface ConnectorHost extends IStateTreeNode {
  view: ViewLike & { assemblyNames: string[] }
}

/**
 * The above on the track's own genome (`viewAssemblyNameFor`), resolved once
 * for the callers that map a whole column list per frame. One
 * `assemblyManager.get` per pass rather than one per locus: a miss there
 * reaches the unrecognized-assembly extension point, which is not a per-item
 * cost. Every locus answers undefined while the assembly is unresolved, which
 * is the same "no line to draw" a per-locus miss gives. A locus does not say
 * which it is on where the track is on several genomes shown, so there the
 * refName alone places it.
 */
export function locusViewportXFor(self: ConnectorHost) {
  const { view } = self
  const assemblyName = viewAssemblyNameFor(self)
  const assembly =
    assemblyName === undefined
      ? undefined
      : getSession(self).assemblyManager.get(assemblyName)
  const own = view.assemblyNames.filter(onTrackAssembly(self))
  const placedOn = own.length === 1 ? own[0] : undefined
  return (refName: string, coord: number) =>
    assembly === undefined
      ? undefined
      : genomicViewportX(view, assembly, refName, coord, placedOn)
}
