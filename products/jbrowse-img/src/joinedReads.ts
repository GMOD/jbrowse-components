/**
 * Summed off the drawn arcs, so the count matches the picture. Read names in
 * both windows would also count reads split to other loci. An arc between
 * chromosomes carries its whole cluster's support, so each cluster adds once,
 * over the lanes too, since clusters are taken across them.
 */
export function readsJoiningRegions(
  arcsByLane: ReadonlyMap<
    string,
    readonly { support: number; cluster?: number }[]
  >,
) {
  const counted = new Set<number>()
  let reads = 0
  for (const arcs of arcsByLane.values()) {
    for (const { support, cluster } of arcs) {
      if (cluster === undefined) {
        reads += support
      } else if (!counted.has(cluster)) {
        counted.add(cluster)
        reads += support
      }
    }
  }
  return reads
}
