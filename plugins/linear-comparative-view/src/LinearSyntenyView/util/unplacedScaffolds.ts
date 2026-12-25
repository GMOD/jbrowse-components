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
// of the genome, so nothing is added to it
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
 * them or taken away, or undefined for a row that would not change. A row that
 * shows only scaffolds keeps them.
 */
export function withUnplacedScaffolds<T extends Sequence, S extends Sequence>(
  row: ScaffoldRow<T, S>,
  show: boolean,
): (T | S)[] | undefined {
  const { shown } = row
  const unplaced = unplacedOf(row)
  if (show) {
    const shownNames = namesOf(shown)
    const hidden = unplaced.filter(r => !shownNames.has(r.refName))
    return hidden.length > 0 && showsWholeGenome(row)
      ? [...shown, ...hidden]
      : undefined
  } else {
    const unplacedNames = namesOf(unplaced)
    const placed = shown.filter(r => !unplacedNames.has(r.refName))
    return placed.length > 0 && placed.length < shown.length
      ? placed
      : undefined
  }
}

/**
 * The sequences the rows' assemblies place on no chromosome, each assembly
 * counted once. `shown` is whether there are some to take away and none left to
 * add, so one scaffold brought in by an off-screen mark does not read as all of
 * them. Undefined where no assembly states its chromosomes.
 */
export function unplacedScaffolds(
  rows: readonly ScaffoldRow<Sequence, Sequence>[],
) {
  const byAssembly = new Map(rows.map(row => [row.assemblyName, row]))
  const unplaced = [...byAssembly.values()].flatMap(row => unplacedOf(row))
  const canHide = rows.some(row => withUnplacedScaffolds(row, false))
  const canShow = rows.some(row => withUnplacedScaffolds(row, true))
  return unplaced.length > 0
    ? {
        count: unplaced.length,
        bp: unplaced.reduce((sum, r) => sum + r.end - r.start, 0),
        shown: canHide && !canShow,
        canToggle: canHide || canShow,
      }
    : undefined
}
