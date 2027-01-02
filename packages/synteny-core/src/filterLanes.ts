import {
  compilePredicates,
  unreadFields,
} from '@jbrowse/core/util/fieldPredicate'
import { isJexl } from '@jbrowse/core/util/jexlStrings'

import { attributeOf, isAttributeLabels } from './colorRamps.ts'

import type { ComparativeWarning } from './ComparativeFetchMixin.ts'
import type { ColorFunctionInputs } from './colorFunctions.ts'
import type {
  FieldPredicate,
  PredicateLane,
} from '@jbrowse/core/util/fieldPredicate'

/** What a comparative payload knows beyond its color inputs. */
export interface FilterExtras {
  // an alignment's length in bp on its own axis
  lengthOf?: (index: number) => number
  // its on-screen width at its wider end, which the automatic floor tests
  widerEndPxOf?: (index: number) => number
  // whether the floor may hide it, false on a picked sequence drawn whole
  floored?: (index: number) => boolean
  // the track every record of this payload came from
  trackId?: string
  // which of the two sequence lanes the view's anchor assembly is on, as the
  // `reference` color field resolves it per level; `query` when unsaid
  referenceSide?: 'query' | 'target'
}

/**
 * Where each field of a comparative payload lives: `length` and `track` from
 * the extras, `strand` and the two sequence names from their lanes, and a
 * measurement or column from its attribute channel, dictionary-coded where
 * the column is text.
 */
export function comparativeLaneOf(
  data: ColorFunctionInputs,
  {
    lengthOf,
    widerEndPxOf,
    floored,
    trackId,
    referenceSide = 'query',
  }: FilterExtras = {},
) {
  const laneOf = (field: string): PredicateLane | undefined => {
    switch (field) {
      case 'reference':
        return laneOf(referenceSide)
      case 'length':
        return lengthOf ? { kind: 'get', get: lengthOf } : undefined
      case 'widerEndPx':
        return widerEndPxOf
          ? {
              kind: 'get',
              get: i => (floored?.(i) === false ? Infinity : widerEndPxOf(i)),
            }
          : undefined
      case 'track':
        return trackId === undefined
          ? undefined
          : { kind: 'get', get: () => trackId }
      case 'strand':
        return { kind: 'number', values: data.strands }
      case 'query':
        return {
          kind: 'labels',
          ids: data.refNameIds,
          labels: data.refNameDict,
        }
      case 'target':
        return {
          kind: 'labels',
          ids: data.mateRefNameIds,
          labels: data.mateRefNameDict,
        }
    }
    const attribute = attributeOf(field)
    const values = data.attributes[attribute]
    if (!values) {
      return undefined
    }
    const range = data.attributeRanges[attribute]
    return range && isAttributeLabels(range)
      ? { kind: 'labels', ids: values, labels: range.labels }
      : { kind: 'number', values }
  }
  return laneOf
}

/**
 * The fields a `filter` tests that this payload has no lane for: a typo, a
 * column no record of the track carries, or a `jexl:` expression, which a
 * comparative view does not evaluate. Each one hides every alignment, unless
 * its entry selects missing values.
 */
export function unreadFilterFields(
  predicates: readonly FieldPredicate[],
  data: ColorFunctionInputs,
  extras?: FilterExtras,
) {
  const laneOf = comparativeLaneOf(data, extras)
  return unreadFields(predicates, field => !!laneOf(field))
}

/** One warning per field `unreadFilterFields` names, none before a fetch lands. */
export function unreadFilterWarnings(
  predicates: readonly FieldPredicate[],
  data: ColorFunctionInputs | undefined,
  extras?: FilterExtras,
): ComparativeWarning[] {
  const unread = data ? unreadFilterFields(predicates, data, extras) : []
  return unread.map(field => ({
    message: `The view's filter tests "${field}", which no alignment in this track carries`,
    effect: isJexl(field)
      ? 'Every alignment is hidden: a synteny filter takes fields, not jexl: expressions.'
      : 'Every alignment is hidden. Check the field name, or remove the entry.',
  }))
}

/** The records a comparative `filter` admits, or undefined to admit all. */
export function comparativeFilter(
  predicates: readonly FieldPredicate[] | undefined,
  data: ColorFunctionInputs,
  extras?: FilterExtras,
) {
  return predicates?.length
    ? compilePredicates(predicates, comparativeLaneOf(data, extras))
    : undefined
}
