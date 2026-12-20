import { breakendLocKey } from '@jbrowse/sv-core'

import type { JunctionEnd, JunctionRecord } from '@jbrowse/core/util/svAlt'

function endKey(end: JunctionEnd) {
  return breakendLocKey(`${end.refName}:${end.pos}`)
}

/**
 * Junction records, one junction per chunk: a record, then the record at its
 * mate end when a panel shows one — the other half of a reciprocal BND pair,
 * or of a row a paired adapter (BEDPE, STAR-Fusion) files under both contigs.
 * A record written once, or whose mate record its display hides, is a chunk
 * of one, and the overlay draws it to its mate position all the same.
 */
export function getVariantJunctions(records: Iterable<JunctionRecord>) {
  const byJunction = new Map<string, JunctionRecord[]>()
  for (const record of records) {
    const key = [endKey(record.own), endKey(record.mate)].sort().join('\t')
    const bucket = byJunction.get(key)
    if (bucket) {
      bucket.push(record)
    } else {
      byJunction.set(key, [record])
    }
  }
  return [...byJunction.values()].map(([first, ...rest]) => {
    const mateKey = endKey(first!.mate)
    const atMate = rest.find(r => endKey(r.own) === mateKey)
    return atMate ? [first!, atMate] : [first!]
  })
}
