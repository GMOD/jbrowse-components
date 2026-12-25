import { wholeGenomeInShownOrder } from './wholeGenomeInShownOrder.ts'

interface Sequence {
  refName: string
  start: number
  end: number
}

/** One row: the regions it shows, and its assembly's with and without scaffolds. */
export interface ScaffoldRow<T extends Sequence, S extends Sequence> {
  shown: readonly S[]
  /** the assembly's `wholeGenomeRegions`: its chromosomes, where it states them */
  chromosomes: readonly T[]
  all: readonly T[]
}

function namesOf(regions: readonly Sequence[]) {
  return new Set(regions.map(r => r.refName))
}

function unplacedIn<T extends Sequence>({
  chromosomes,
  all,
}: {
  chromosomes: readonly T[]
  all: readonly T[]
}) {
  const placed = namesOf(chromosomes)
  return all.filter(r => !placed.has(r.refName))
}

/**
 * The sequences the rows' assemblies place on no chromosome, and whether any
 * row shows one. Undefined where no assembly states which those are.
 */
export function unplacedScaffolds(
  rows: readonly ScaffoldRow<Sequence, Sequence>[],
) {
  const perRow = rows.map(row => {
    const unplaced = unplacedIn(row)
    const names = namesOf(unplaced)
    return { unplaced, shown: row.shown.some(r => names.has(r.refName)) }
  })
  const unplaced = perRow.flatMap(row => row.unplaced)
  return unplaced.length > 0
    ? {
        count: unplaced.length,
        bp: unplaced.reduce((sum, r) => sum + r.end - r.start, 0),
        shown: perRow.some(row => row.shown),
      }
    : undefined
}

/**
 * The regions a row shows with its unplaced scaffolds added or taken away, or
 * undefined to leave it as it is. Added after the chromosomes, whose order and
 * flips stay, and only to a row showing every chromosome: one narrowed to a
 * locus was not asked for the rest of the genome.
 */
export function withUnplacedScaffolds<T extends Sequence, S extends Sequence>(
  row: ScaffoldRow<T, S>,
  show: boolean,
): (T | S)[] | undefined {
  const { shown, chromosomes, all } = row
  const unplaced = namesOf(unplacedIn(row))
  const shownNames = namesOf(shown)
  if (unplaced.size === 0) {
    return undefined
  }
  if (show) {
    return chromosomes.every(r => shownNames.has(r.refName))
      ? wholeGenomeInShownOrder(all, shown)
      : undefined
  }
  const kept = shown.filter(r => !unplaced.has(r.refName))
  return kept.length > 0 && kept.length < shown.length ? kept : undefined
}
