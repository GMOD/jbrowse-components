import { censusFields } from './fieldCensus.ts'
import { MAX_GROUPS, compareGroupKeys } from './groupKeys.ts'

import type { Feature } from './simpleFeature.ts'

export interface GroupByCandidate {
  field: string
  // In section order, less the '' catch-all; empty once the field overflowed.
  values: string[]
  // Some feature in view carries no value, which is a section of its own.
  missing: boolean
  // Grouping by this field would fill more than MAX_GROUPS sections.
  overflow: boolean
}

/**
 * The attributes the features carry, each with the distinct values a facet on
 * it would section by, read off the field census (`censusFields`), whose count
 * of a field stops once it passes the cap. The dialog scans once per open, so
 * a thousand genes is ~20ms.
 */
export function summarizeGroupByCandidates(
  features: Iterable<Feature>,
): GroupByCandidate[] {
  const { n, fields } = censusFields(features, MAX_GROUPS)
  return (
    fields
      // the dialog offers strand as its own choice
      .filter(({ field }) => field !== 'strand')
      .sort((a, b) => compareGroupKeys(a.field, b.field))
      .map(({ field, carried, values }) => {
        const missing = carried < n
        const listed =
          values && values.length + (missing ? 1 : 0) <= MAX_GROUPS
            ? values
            : undefined
        return {
          field,
          values: listed ? [...listed].sort(compareGroupKeys) : [],
          missing,
          overflow: listed === undefined,
        }
      })
  )
}

/**
 * Several scans' candidates as one, for a track whose genomes are scanned
 * apart: a field takes every scan's values, and is missing where a scan that
 * listed any field lacks it.
 */
export function mergeGroupByCandidates(
  scans: readonly GroupByCandidate[][],
): GroupByCandidate[] {
  const held = scans.filter(scan => scan.length > 0)
  const byField = Map.groupBy(held.flat(), c => c.field)
  return [...byField]
    .sort(([a], [b]) => compareGroupKeys(a, b))
    .map(([field, found]) => {
      const values = [...new Set(found.flatMap(c => c.values))]
      const missing = found.length < held.length || found.some(c => c.missing)
      const overflow =
        found.some(c => c.overflow) ||
        values.length + (missing ? 1 : 0) > MAX_GROUPS
      return {
        field,
        values: overflow ? [] : values.sort(compareGroupKeys),
        missing,
        overflow,
      }
    })
}
