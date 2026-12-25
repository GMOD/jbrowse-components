interface Sequence {
  refName: string
  start: number
  end: number
}

/** One row: the regions it shows, and its assembly's with and without scaffolds. */
export interface ScaffoldRow<T extends Sequence, S extends Sequence> {
  assemblyName: string
  shown: readonly S[]
  /** the assembly's `wholeGenomeRegions`: its chromosomes, where it states them */
  chromosomes: readonly T[]
  all: readonly T[]
}

function namesOf(regions: readonly Sequence[]) {
  return new Set(regions.map(r => r.refName))
}

function unplacedOf<T extends Sequence>({
  chromosomes,
  all,
}: {
  chromosomes: readonly T[]
  all: readonly T[]
}) {
  const placed = namesOf(chromosomes)
  return all.filter(r => !placed.has(r.refName))
}

// A row narrowed to a locus, a contig or some slices was not asked for the rest
// of the genome, and could not get back what a toggle took from it
function showsWholeGenome({
  shown,
  chromosomes,
}: ScaffoldRow<Sequence, Sequence>) {
  const shownByName = new Map(shown.map(r => [r.refName, r]))
  return chromosomes.every(c => {
    const r = shownByName.get(c.refName)
    return r !== undefined && r.start <= c.start && r.end >= c.end
  })
}

/**
 * The regions a row shows with its assembly's unplaced scaffolds added after
 * them or taken away, or undefined for a row the toggle leaves as it is.
 */
export function withUnplacedScaffolds<T extends Sequence, S extends Sequence>(
  row: ScaffoldRow<T, S>,
  show: boolean,
): (T | S)[] | undefined {
  const unplaced = unplacedOf(row)
  if (unplaced.length === 0 || !showsWholeGenome(row)) {
    return undefined
  }
  const shownNames = namesOf(row.shown)
  const unplacedNames = namesOf(unplaced)
  const regions = show
    ? [...row.shown, ...unplaced.filter(r => !shownNames.has(r.refName))]
    : row.shown.filter(r => !unplacedNames.has(r.refName))
  return regions.length === row.shown.length ? undefined : regions
}

/**
 * The sequences the rows' assemblies place on no chromosome, each assembly
 * counted once, with whether a toggle would take any away (`shown`) and whether
 * it would change a row at all. Undefined where no assembly states its
 * chromosomes.
 */
export function unplacedScaffolds(
  rows: readonly ScaffoldRow<Sequence, Sequence>[],
) {
  const byAssembly = new Map(rows.map(row => [row.assemblyName, row]))
  const unplaced = [...byAssembly.values()].flatMap(row => unplacedOf(row))
  const shown = rows.some(row => withUnplacedScaffolds(row, false))
  return unplaced.length > 0
    ? {
        count: unplaced.length,
        bp: unplaced.reduce((sum, r) => sum + r.end - r.start, 0),
        shown,
        canToggle: shown || rows.some(row => withUnplacedScaffolds(row, true)),
      }
    : undefined
}
