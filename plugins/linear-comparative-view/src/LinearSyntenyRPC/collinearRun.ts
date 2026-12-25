export interface RunMember {
  start: number
  end: number
  strand: number
  mateRefName: string
  mateStart: number
  mateEnd: number
}

// how much of the shorter of two alignments may overlap its neighbour, on each
// axis by that axis's own lengths
const MAX_OVERLAP = 0.5

function within(gap: number, between: number, a: number, b: number) {
  return between <= gap && between >= -MAX_OVERLAP * Math.min(a, b)
}

/** `b` starts at or after `a`, and follows it along both genomes. */
function follows(a: RunMember, b: RunMember, gap: number) {
  return (
    within(gap, b.start - a.end, a.end - a.start, b.end - b.start) &&
    within(
      gap,
      a.strand < 0 ? a.mateStart - b.mateEnd : b.mateStart - a.mateEnd,
      a.mateEnd - a.mateStart,
      b.mateEnd - b.mateStart,
    )
  )
}

/**
 * The run of alignments `seed`, one of `members`, belongs to: every one reached
 * from it through neighbours on the same mate contig and strand that advance
 * along both genomes with at most `gap` bp between them on either.
 *
 * Any neighbour joins rather than the nearest alone, since a nearest-first walk
 * gives a different run from each genome.
 */
export function collinearRun<T extends RunMember>(
  members: readonly T[],
  seed: T,
  gap: number,
): T[] {
  const pool = members
    .filter(m => m.mateRefName === seed.mateRefName && m.strand === seed.strand)
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const parent = pool.map((_, i) => i)
  const root = (i: number) => {
    let r = i
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]!]!
      r = parent[r]!
    }
    return r
  }
  // forward from each only as far as it can reach, so one long alignment
  // widens its own scan and nobody else's
  for (const [i, a] of pool.entries()) {
    for (let j = i + 1; j < pool.length && pool[j]!.start - a.end <= gap; j++) {
      if (root(i) !== root(j) && follows(a, pool[j]!, gap)) {
        parent[root(j)] = root(i)
      }
    }
  }
  const run = root(pool.indexOf(seed))
  return pool.filter((_, i) => root(i) === run)
}
