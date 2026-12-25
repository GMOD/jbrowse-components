import { breakendLocKey } from '@jbrowse/sv-core'

import type { JunctionEnd, JunctionRecord } from '@jbrowse/core/util/svAlt'

// An inversion's two junctions can join one pair of positions, one keeping the
// left of both and the other the right. Any other pair of sides is left out,
// since two records of one junction can disagree on it: the halves of a BEDPE
// row with one strand, or TRA records that both state STRANDS as `+-`.
function endKeys({ own, mate }: JunctionRecord) {
  const side = own.keeps === mate.keeps ? own.keeps : 0
  const key = ({ refName, pos }: JunctionEnd) =>
    breakendLocKey(`${refName}:${pos}:${side}`)
  return { own: key(own), mate: key(mate) }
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
    const { own, mate } = endKeys(record)
    const key = [own, mate].sort().join('\t')
    const bucket = byJunction.get(key)
    if (bucket) {
      bucket.push(record)
    } else {
      byJunction.set(key, [record])
    }
  }
  return [...byJunction.values()].map(([first, ...rest]) => {
    const { mate } = endKeys(first!)
    const atMate = rest.find(r => endKeys(r).own === mate)
    return atMate ? [first!, atMate] : [first!]
  })
}
