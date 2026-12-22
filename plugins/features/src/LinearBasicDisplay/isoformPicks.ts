// What chose the transcript each collapsed gene is showing. Counts rather than
// a flag, because one window holds both rules: NCBI tags its protein-coding
// genes and leaves most non-coding ones alone, so "something here used a tag"
// is true of nearly every window.
export interface IsoformPicks {
  byTag: Record<string, number>
  byLength: number
}

// One tag, two spellings: NCBI's GFF3 writes `tag=MANE Select` and GENCODE's
// `tag=MANE_Select`. Left apart, a window carrying both splits its own majority
// and the chip names the smaller half.
function tagRule(tag: string) {
  return tag.replaceAll('_', ' ')
}

export function tallyIsoformPicks(
  genes: Iterable<{ canonicalTag?: string }>,
): IsoformPicks {
  const byTag: Record<string, number> = {}
  let byLength = 0
  for (const { canonicalTag } of genes) {
    if (canonicalTag === undefined) {
      byLength++
    } else {
      const rule = tagRule(canonicalTag)
      byTag[rule] = (byTag[rule] ?? 0) + 1
    }
  }
  return { byTag, byLength }
}

// Ties break by name so panning between two equally common tags does not swap
// the chip's word back and forth.
function sortedTags(picks: IsoformPicks | undefined) {
  return Object.entries(picks?.byTag ?? {}).sort(
    ([a, x], [b, y]) => y - x || a.localeCompare(b),
  )
}

// The length fallback sorts last however common it is: it applies only where
// no other rule did, and reading it first implies the annotation names nothing.
export function isoformPickEntries(
  picks: IsoformPicks | undefined,
): [string, number][] {
  const length = picks?.byLength ?? 0
  const tags = sortedTags(picks)
  return length > 0 ? [...tags, ['longest coding', length]] : tags
}

export function dominantIsoformTag(picks: IsoformPicks | undefined) {
  return sortedTags(picks)[0]?.[0]
}

export function anyIsoformsHidden(picks: IsoformPicks | undefined) {
  return (
    picks !== undefined &&
    (picks.byLength > 0 || Object.keys(picks.byTag).length > 0)
  )
}
