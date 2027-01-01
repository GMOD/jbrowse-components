import { ASSEMBLY_PATTERN, laneTrackIdMatcher } from './laneTrackPattern.ts'

// `jbrowse validate` carries a copy of this file (scripts/generateMarkRules.ts),
// so it imports nothing outside this folder.

export interface LaneTrackProblem {
  slot: string
  message: string
}

/** What the rules read of a `laneTracks` entry, from a config or a file. */
export interface LaneTrackRuleEntry {
  name: string
  tracks: readonly string[]
  fromSequence: unknown
  markTypes: readonly string[]
}

/** Whether an entry is blank space between strips: no source, and no name. */
export function isSpacer({
  name,
  tracks,
  fromSequence,
}: Pick<LaneTrackRuleEntry, 'name' | 'tracks' | 'fromSequence'>) {
  return tracks.length === 0 && !fromSequence && name === ''
}

/** The mark types a strip has no way to draw, which the schema still takes. */
const UNDRAWN_MARKS: ReadonlySet<string> = new Set(['text', 'link'])

/**
 * Each of `entries` no track's id answers to, as a problem of `slot`; none while
 * `trackIds` is unknown, as where a hub's tracks are not read.
 */
export function unmatchedTrackProblems(
  slot: string,
  entries: readonly string[],
  trackIds: readonly string[] | undefined,
): LaneTrackProblem[] {
  return entries
    .filter(entry => trackIds && !trackIds.some(laneTrackIdMatcher(entry)))
    .map(entry => ({
      slot,
      message: entry.includes(ASSEMBLY_PATTERN)
        ? `no track's id reads ${entry} with a genome's name written in`
        : `no track has the id ${entry}`,
    }))
}

/** What an entry asks for that no strip can draw, its adapter type aside. */
export function laneTrackRuleProblems(
  entry: LaneTrackRuleEntry,
): LaneTrackProblem[] {
  const { tracks, fromSequence, markTypes } = entry
  return [
    ...(tracks.length === 0 && !fromSequence && !isSpacer(entry)
      ? [
          {
            slot: 'tracks',
            message: 'empty beside no fromSequence, so every lane is blank',
          },
        ]
      : []),
    ...markTypes.flatMap((type, i) =>
      UNDRAWN_MARKS.has(type)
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
