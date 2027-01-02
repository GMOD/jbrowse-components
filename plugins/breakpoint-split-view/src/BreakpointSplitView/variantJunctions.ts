import {
  junctionEndKeys,
  junctionKeys,
  sidedPositionKey,
} from '@jbrowse/sv-core'

import type { JunctionRecord } from '@jbrowse/core/util/svAlt'

/**
 * Junction records, one junction per chunk: a record, then the record at its
 * mate end when a panel shows one — the other half of a reciprocal BND pair,
 * or of a row a paired adapter (BEDPE, STAR-Fusion) files under both contigs.
 * A record written once, or whose mate record its display hides, is a chunk
 * of one, and the overlay draws it to its mate position all the same.
 */
export function getVariantJunctions(junctionRecords: Iterable<JunctionRecord>) {
  const records = [...junctionRecords]
  const keys = junctionKeys(records, sidedPositionKey)
  const byJunction = new Map<string, JunctionRecord[]>()
  for (const [i, record] of records.entries()) {
    const key = keys[i]!
    const bucket = byJunction.get(key)
    if (bucket) {
      bucket.push(record)
    } else {
      byJunction.set(key, [record])
    }
  }
  return [...byJunction.values()].map(([first, ...rest]) => {
    const { mateId } = first!
    const { mate } = junctionEndKeys(first!)
    const atMate = rest.find(
      r =>
        (mateId !== undefined && r.name === mateId) ||
        junctionEndKeys(r).own === mate,
    )
    return atMate ? [first!, atMate] : [first!]
  })
}
