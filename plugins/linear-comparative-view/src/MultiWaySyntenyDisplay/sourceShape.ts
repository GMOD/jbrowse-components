import { isNamedRecord } from '../syntenyMate.ts'
import { readsCopies } from './copyLane.ts'

import type { LaneRowsField } from './copyLane.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * A header's `lanesReadAgainstAnchor`: a source that answers lane pairs on the
 * anchor asking that each lane be read against the anchor instead
 */
export function headerReadsAgainstAnchor(header: unknown) {
  return (
    typeof header === 'object' &&
    header !== null &&
    'lanesReadAgainstAnchor' in header &&
    header.lanesReadAgainstAnchor === true
  )
}

/**
 * A header's `haplotypeLanes`: a source whose lanes are haplotypes, each
 * drawing every piece of itself the window places
 */
export function headerDeclaresHaplotypeLanes(header: unknown) {
  return (
    typeof header === 'object' &&
    header !== null &&
    'haplotypeLanes' in header &&
    header.haplotypeLanes === true
  )
}

/**
 * A header's `lanesDrawEveryContig`: a source whose lanes are haplotypes in
 * contigs that are pieces of one sequence, so a lane draws each of them its row
 * has room for, and not only the one holding most of the window
 */
export function headerDrawsEveryContig(header: unknown) {
  return (
    typeof header === 'object' &&
    header !== null &&
    'lanesDrawEveryContig' in header &&
    header.lanesDrawEveryContig === true
  )
}

/**
 * Whether each gutter reads its far lane against the anchor: a source that
 * names an anchor and answers no lane pairs states each lane against it
 * alone, as does one whose header sets `lanesReadAgainstAnchor`, and so does
 * any source for copy lanes, since two copies of one genome are paired only
 * through the anchor gene they share
 */
export function rowsReadAgainstAnchor(
  capabilities: readonly string[],
  starAnchor: string | undefined,
  field: LaneRowsField,
  headerAgainstAnchor = false,
) {
  return (
    readsCopies(field) ||
    (starAnchor !== undefined &&
      (headerAgainstAnchor || !capabilities.includes('lanePairsOnAnchor')))
  )
}

/**
 * The fetches beyond the anchor's that its records call for: each adjacent
 * lane pair's alignments, or each mate lane's own rows of a gene table, which a
 * star indexes on its anchor alone and lanes read against the anchor never
 * draw. With `spanned` (`rows.spans`), the lane pairs whether or not the
 * anchor's window holds a record
 */
export function laneFetchesFor(
  features: readonly Feature[],
  rowsVsAnchor: boolean,
  starAnchor: string | undefined,
  spanned = false,
) {
  const named = features.some(isNamedRecord)
  return {
    lanePairs: (features.length > 0 || spanned) && !named && !rowsVsAnchor,
    laneRows: named && starAnchor === undefined && !rowsVsAnchor,
  }
}

export const LANE_ORDER_SETTINGS = ['auto', 'listed', 'structure'] as const

export type LaneOrderSetting = (typeof LANE_ORDER_SETTINGS)[number]

/**
 * `rows.order` resolved: how the lanes `rows.sort` names none of follow it.
 * `auto` is `structure` for haplotypes read off a graph, whose cohort is
 * listed in no order a ribbon chain follows, and `listed` for every other
 * source
 */
export function laneOrderingOf(
  setting: LaneOrderSetting,
  capabilities: readonly string[],
  fetches: { lanePairs: boolean },
): Exclude<LaneOrderSetting, 'auto'> {
  return setting === 'auto'
    ? fetches.lanePairs && capabilities.includes('lanePairsOnAnchor')
      ? 'structure'
      : 'listed'
    : setting
}

/**
 * The anchor's name in a lane's `vs` badge and the legend where the lanes
 * read against it: its label beside copy lanes, whose labels name their
 * genome's, else the assembly's display name
 */
export function againstAnchorName(
  rowsVsAnchor: boolean,
  field: LaneRowsField,
  anchor: string,
  labelOf: (lane: string) => string,
  displayNameOf: (assemblyName: string) => string,
) {
  return rowsVsAnchor
    ? readsCopies(field)
      ? labelOf(anchor)
      : displayNameOf(anchor)
    : undefined
}
