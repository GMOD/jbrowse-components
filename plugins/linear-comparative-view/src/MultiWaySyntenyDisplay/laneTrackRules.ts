import { ASSEMBLY_PATTERN, laneTrackIdMatcher } from './laneTrackPattern.ts'

// `jbrowse validate` carries a copy of this file (scripts/generateMarkRules.ts),
// so it imports nothing outside this folder.

export interface LaneTrackProblem {
  slot: string
  message: string
}

/** What the rules read of a `laneTracks` entry, from a config or a file. */
export interface LaneTrackRuleEntry {
  tracks: readonly string[]
  fromSequence: unknown
  markTypes: readonly string[]
}

/** The mark types a strip has no way to draw, which the schema still takes. */
const UNDRAWN_MARKS: readonly string[] = ['text', 'link']

/** Each of `entries` no track's id answers to, as a problem of `slot`. */
export function unmatchedTrackProblems(
  slot: string,
  entries: readonly string[],
  trackIds: readonly string[],
): LaneTrackProblem[] {
  return entries
    .filter(entry => !trackIds.some(laneTrackIdMatcher(entry)))
    .map(entry => ({
      slot,
      message: entry.includes(ASSEMBLY_PATTERN)
        ? `no track's id reads ${entry} with a genome's name written in`
        : `no track has the id ${entry}`,
    }))
}

/** What an entry asks for that no strip can draw, its adapter type aside. */
export function laneTrackRuleProblems({
  tracks,
  fromSequence,
  markTypes,
}: LaneTrackRuleEntry): LaneTrackProblem[] {
  return [
    ...(tracks.length === 0 && !fromSequence
      ? [
          {
            slot: 'tracks',
            message: 'empty beside no fromSequence, so every lane is blank',
          },
        ]
      : []),
    ...markTypes.flatMap((type, i) =>
      UNDRAWN_MARKS.includes(type)
        ? [
            {
              slot: `marks.${i}.mark`,
              message: `a ${type} mark is not drawn in a lane`,
            },
          ]
        : [],
    ),
  ]
}
