import { breakendLocKey } from './util.ts'

import type { JunctionEnd } from '@jbrowse/core/util/svAlt'

interface Locus {
  refName: string
  pos: number
}

/** A record that may be one half of a breakend pair; `name` is its VCF ID. */
export interface PairableRecord {
  name?: string
  mateId?: string
  own: Locus
  mate: Locus
}

// Manta and DRAGEN place the two halves of a pair apart by the homology at the
// junction. Farther than this, an id two callers both use is no pair.
const PAIR_DRIFT_BP = 1000

function driftBetween(a: Locus, b: Locus) {
  return breakendLocKey(a.refName) === breakendLocKey(b.refName)
    ? Math.abs(a.pos - b.pos)
    : Infinity
}

/**
 * The key of each end of a junction, by its position and the side it keeps. An
 * inversion's two junctions can join one pair of positions, one keeping the
 * left of both and the other the right. Any other pair of sides is left out,
 * since two records of one junction can disagree on it: the halves of a BEDPE
 * row with one strand, or TRA records that both state STRANDS as `+-`.
 */
export function junctionEndKeys({
  own,
  mate,
}: {
  own: JunctionEnd
  mate: JunctionEnd
}) {
  const side = own.keeps === mate.keeps ? own.keeps : 0
  const key = ({ refName, pos }: JunctionEnd) =>
    breakendLocKey(`${refName}:${pos}:${side}`)
  return { own: key(own), mate: key(mate) }
}

/** `junctionKeys`' position key that tells junctions apart by `junctionEndKeys` */
export function sidedPositionKey(ends: {
  own: JunctionEnd
  mate: JunctionEnd
}) {
  const { own, mate } = junctionEndKeys(ends)
  return [own, mate].sort().join('\t')
}

/**
 * #api
 * The key of the junction each record states, one per record: records of one
 * junction share it. `positionKey` files a record by its two ends, and a pair
 * whose halves disagree on those is joined by MATEID where both halves are in
 * `records`.
 */
export function junctionKeys<R extends PairableRecord>(
  records: readonly R[],
  positionKey: (record: R) => string,
) {
  const keys = records.map(positionKey)
  const indicesByName = new Map<string, number[]>()
  for (const [i, { name, mateId }] of records.entries()) {
    if (name !== undefined && mateId !== undefined) {
      const indices = indicesByName.get(name)
      if (indices) {
        indices.push(i)
      } else {
        indicesByName.set(name, [i])
      }
    }
  }
  const sameAs = new Map<string, string>()
  for (const [i, record] of records.entries()) {
    let nearest: number | undefined
    let least = PAIR_DRIFT_BP
    for (const j of indicesByName.get(record.mateId ?? '') ?? []) {
      const other = records[j]!
      const drift = Math.max(
        driftBetween(record.mate, other.own),
        driftBetween(other.mate, record.own),
      )
      if (j !== i && other.mateId === record.name && drift <= least) {
        nearest = j
        least = drift
      }
    }
    if (nearest !== undefined && keys[i]! > keys[nearest]!) {
      sameAs.set(keys[i]!, keys[nearest]!)
    }
  }
  return keys.map(key => sameAs.get(key) ?? key)
}
