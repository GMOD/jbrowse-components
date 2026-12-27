import {
  clampToListedContig,
  getSession,
  notEmpty,
  pluralize,
  viewAssemblyNameFor,
} from '@jbrowse/core/util'
import { gatherOverlapsInOrder } from '@jbrowse/sv-core'

import { showLinkedRegionsWithUndo } from './showLinkedRegions.ts'

import type { AlignedSegment } from '../shared/splitAlignment.ts'
import type { UnitDisplay } from './showLinkedRegions.ts'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/**
 * Replace the view's displayed regions with one window per segment of a split
 * read, in read order, so the whole molecule is on screen side by side. Each
 * window is padded by its segment's own length. Windows that touch on one
 * refName merge, the same framing `viewMateRegionInCurrentView` gives a mate,
 * even when the read visits another locus between them: the linked-reads pass
 * connects a read in only one of the regions that fetched it, so a second
 * window over the same reads would draw them again with no connector. A merged
 * window sits where its earliest segment does. Inserting a hop's hidden
 * windows beside the current ones instead was declined: one more menu item
 * for a small gain.
 */
export function viewSplitAlignmentRegionsInCurrentView({
  view,
  display,
  segments,
}: {
  view: LinearGenomeViewModel
  display: UnitDisplay
  segments: AlignedSegment[]
}) {
  const session = getSession(view)
  const assemblyName = viewAssemblyNameFor(display)
  const assembly = assemblyName
    ? session.assemblyManager.get(assemblyName)
    : undefined
  if (!assembly) {
    return
  }
  const loci = segments.map(({ refName, start, end }) => {
    const pad = Math.max(end - start, 100)
    return clampToListedContig(assembly, {
      refName,
      start: start - pad,
      end: end + pad,
    })
  })
  const regions = loci.map(locus => locus.region).filter(notEmpty)
  if (regions.length === 0) {
    session.notify(
      `None of this read's ${segments.length} aligned segments lands inside a contig of ${assembly.name}`,
      'warning',
    )
    return
  }
  const dropped = loci.filter(locus => locus.region === undefined)
  const pastEnd = dropped.filter(locus => locus.onAssembly)
  const unlisted = dropped.filter(locus => !locus.onAssembly)
  const windows = gatherOverlapsInOrder(regions)
  const shown = `Showing ${windows.length} aligned ${pluralize(windows.length, 'segment')} of this read`
  const leftOut = [
    pastEnd.length
      ? `${pastEnd.length} ${pluralize(pastEnd.length, 'segment')} past the end of ${[...new Set(pastEnd.map(l => l.refName))].join(', ')}`
      : undefined,
    unlisted.length
      ? `${unlisted.length} ${pluralize(unlisted.length, 'segment')} on ${[...new Set(unlisted.map(l => l.refName))].join(', ')}, which ${assembly.name} does not have`
      : undefined,
  ].filter(notEmpty)
  showLinkedRegionsWithUndo({
    view,
    display,
    regions: windows,
    message: leftOut.length
      ? `${shown} — left out ${leftOut.join(' and ')}`
      : shown,
  })
}
