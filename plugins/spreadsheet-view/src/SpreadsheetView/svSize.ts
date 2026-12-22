import { SimpleFeature } from '@jbrowse/core/util'
import { breakendLocKey, junctionEnds } from '@jbrowse/sv-core'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { JunctionEnd } from '@jbrowse/sv-core'

/**
 * How big a structural variant is, which `end - start` is not: an insertion
 * occupies one reference base and states its size in `INFO.SVLEN`.
 *
 * - Ends on two chromosomes have no size, whatever SVLEN says: Sniffles writes
 *   one on `<TRA>` records that measures nothing.
 * - Otherwise a declared SVLEN wins, or for a record naming no other end an
 *   SVINSLEN: beside another end it counts bases added at the junction.
 * - Failing that, a VCF record measures between its two junctions, a paired
 *   row takes the farther of its footprint and the distance between its ends,
 *   and a record naming no other end is its footprint.
 */
export function svSize(
  data: SimpleFeatureSerialized,
  ends = junctionEnds(new SimpleFeature(data)),
) {
  if (
    ends !== undefined &&
    breakendLocKey(ends.mate.refName) !== breakendLocKey(data.refName)
  ) {
    return undefined
  }

  const info = data.INFO as Record<string, unknown[]> | undefined
  const declared =
    info?.SVLEN?.[0] ?? (ends === undefined ? info?.SVINSLEN?.[0] : undefined)
  // narrowed rather than coerced: `Number(null)` and `Number([])` are both 0,
  // so a malformed SVLEN would otherwise report a zero-length SV rather than
  // falling through to the endpoints
  const svLen =
    typeof declared === 'number'
      ? declared
      : typeof declared === 'string'
        ? Number(declared)
        : Number.NaN
  if (!Number.isNaN(svLen)) {
    return Math.abs(svLen)
  }

  const footprint = data.end - data.start
  return ends === undefined
    ? footprint
    : data.mate === undefined
      ? Math.abs(seam(ends.mate) - seam(ends.own))
      : Math.max(footprint, Math.abs(ends.mate.pos - ends.own.pos))
}

function seam(end: JunctionEnd) {
  return end.pos + (end.keeps === -1 ? 1 : 0)
}
