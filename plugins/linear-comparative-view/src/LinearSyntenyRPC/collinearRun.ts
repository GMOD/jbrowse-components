import type { Feature } from '@jbrowse/core/util'

export interface RunMember {
  start: number
  end: number
  strand: number
  mateRefName: string
  mateStart: number
  mateEnd: number
}

export interface CollinearRun {
  start: number
  end: number
  mateStart: number
  mateEnd: number
  count: number
}

// how much of the shorter of two alignments may overlap its neighbour, on each
// axis by that axis's own lengths
const MAX_OVERLAP = 0.5

function follows(gap: number, before: number, lengths: [number, number]) {
  return before <= gap && before >= -MAX_OVERLAP * Math.min(...lengths)
}

function adjacent(a: RunMember, b: RunMember, gap: number) {
  return (
    follows(gap, b.start - a.end, [a.end - a.start, b.end - b.start]) &&
    follows(
      gap,
      a.strand < 0 ? a.mateStart - b.mateEnd : b.mateStart - a.mateEnd,
      [a.mateEnd - a.mateStart, b.mateEnd - b.mateStart],
    )
  )
}

export function runMember(feature: Feature): RunMember | undefined {
  const mate = feature.get('mate') as
    | { refName: string; start: number; end: number }
    | undefined
  return mate
    ? {
        start: feature.get('start'),
        end: feature.get('end'),
        strand: feature.get('strand') ?? 1,
        mateRefName: mate.refName,
        mateStart: mate.start,
        mateEnd: mate.end,
      }
    : undefined
}

/**
 * The run of alignments `seed` belongs to: every one reached from it through
 * neighbours on the same mate contig and strand that advance along both genomes
 * with at most `gap` bp between them on either.
 *
 * Reached through any neighbour rather than the nearest, since a nearest-first
 * walk gives a different run from each genome: 162 of 249 peach and grape runs
 * agreed that way, and all of them this way.
 */
export function collinearRun(
  members: readonly RunMember[],
  seed: RunMember,
  gap: number,
): CollinearRun {
  const pool = members
    .filter(m => m.mateRefName === seed.mateRefName && m.strand === seed.strand)
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const longest = pool.reduce((max, m) => Math.max(max, m.end - m.start), 0)
  const reach = gap + longest
  const seen = new Set<number>()
  const queue = pool.flatMap((m, i) =>
    m.start === seed.start &&
    m.end === seed.end &&
    m.mateStart === seed.mateStart &&
    m.mateEnd === seed.mateEnd
      ? [i]
      : [],
  )
  const run = {
    start: seed.start,
    end: seed.end,
    mateStart: seed.mateStart,
    mateEnd: seed.mateEnd,
    count: 0,
  }
  for (const i of queue) {
    seen.add(i)
  }
  while (queue.length) {
    const i = queue.pop()!
    const m = pool[i]!
    run.start = Math.min(run.start, m.start)
    run.end = Math.max(run.end, m.end)
    run.mateStart = Math.min(run.mateStart, m.mateStart)
    run.mateEnd = Math.max(run.mateEnd, m.mateEnd)
    run.count++
    const visit = (j: number, joined: boolean) => {
      if (joined && !seen.has(j)) {
        seen.add(j)
        queue.push(j)
      }
    }
    for (
      let j = i + 1;
      j < pool.length && pool[j]!.start - m.start <= reach;
      j++
    ) {
      visit(j, adjacent(m, pool[j]!, gap))
    }
    for (let j = i - 1; j >= 0 && m.start - pool[j]!.start <= reach; j--) {
      visit(j, adjacent(pool[j]!, m, gap))
    }
  }
  return run
}
