import type { LaneLinks } from './alignmentOps.ts'
import type { LanePair } from './laneFetch.ts'
import type { Feature } from '@jbrowse/core/util'

/** the fewest bases without a ribbon, on one side of one pair, the notice needs */
export const REPEAT_NOTICE_MIN_BP = 1000

export const REPEAT_NOTICE =
  'Some repeated sequence here has no ribbon. A ribbon joins one copy; to match copy to copy, align the haplotype sequences.'

export const REPEAT_NOTICE_HELP =
  'A ribbon joins sequence that sits on the same graph node. In a tandem repeat the graph decides which copies share a node, so a ribbon may join a different copy than a sequence aligner would pick, and extra copies get no ribbon.'

/**
 * A lane pair's record stating, on each side, its bases on graph nodes both
 * lanes walk, either more than once, that no ribbon joins: a point that draws
 * nothing
 */
export function isWithoutRibbonRecord(feature: Feature) {
  return feature.get('type') === 'withoutRibbon'
}

function bpOf(feature: Feature, name: string) {
  const value: unknown = feature.get(name)
  return typeof value === 'number' ? value : 0
}

/** whether one side of a shown lane pair reaches the floor */
export function showsRepeatNotice(
  pairs: readonly LanePair[],
  links: ReadonlyMap<string, LaneLinks>,
) {
  return pairs.some(({ key }) =>
    (links.get(key)?.links ?? []).some(
      link =>
        isWithoutRibbonRecord(link) &&
        Math.max(
          bpOf(link, 'repeatBpWithoutRibbon'),
          bpOf(link, 'mateRepeatBpWithoutRibbon'),
        ) >= REPEAT_NOTICE_MIN_BP,
    ),
  )
}
