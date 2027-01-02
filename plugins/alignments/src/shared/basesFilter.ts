import { floorOf, predicatesOf } from '@jbrowse/core/util/fieldPredicate'

import { entriesOn, mergeFilter, withFields } from './alignmentsFilter.ts'
import {
  CODE,
  CONTEXT,
  PROBABILITY,
  basesEntryProblems,
  valuesOf,
} from './basesFilterRules.ts'

import type { BasesFilter } from './types.ts'
import type {
  FieldPredicate,
  FieldsPatch,
  Floor,
} from '@jbrowse/core/util/fieldPredicate'
import type { CytosineContextLevel } from '@jbrowse/modifications-utils'

export { CODE, CONTEXT, PROBABILITY } from './basesFilterRules.ts'

const EVERY_CONTEXT: readonly CytosineContextLevel[] = ['CG', 'CHG', 'CHH']

/**
 * What `pileup.bases.filter` applies with nothing written: calls of
 * probability 0.5 and up, in the by-type view, and the CG context. Below 0.5 a
 * call is less likely than an unmodified base, and a model that scores every A
 * or C lists mostly those. A written entry replaces these on its own field, and
 * a bare `{ field }` drops them.
 */
export const BASES_FILTER_DEFAULTS: readonly FieldPredicate[] = [
  { field: PROBABILITY, gte: 0.5 },
  { field: CONTEXT, oneOf: ['CG'] },
]

function contextOf(entries: FieldPredicate[]) {
  const values = valuesOf(entries)
  const named = EVERY_CONTEXT.filter(level => values?.includes(level))
  return named.length > 0 ? named : EVERY_CONTEXT
}

/** A written `pileup.bases.filter` list over its defaults, as the extract reads it. */
export function basesFilterOf(filter: unknown): BasesFilter {
  const merged = mergeFilter(predicatesOf(filter), BASES_FILTER_DEFAULTS)
  const codes = valuesOf(entriesOn(merged, CODE))
  return {
    probability: floorOf(merged, PROBABILITY) ?? { min: 0, strict: false },
    context: contextOf(entriesOn(merged, CONTEXT)),
    ...(codes ? { codes } : {}),
  }
}

export const DEFAULT_BASES_FILTER = basesFilterOf([])

/**
 * The written list with each field the patch names replaced, as `withFields`
 * does for the display's `filter`: `undefined` returns a field to its default.
 */
export function withBasesFields(
  written: readonly FieldPredicate[],
  patch: FieldsPatch,
) {
  return withFields(written, patch, BASES_FILTER_DEFAULTS)
}

/** The `context` entries naming `contexts`, none for every cytosine. */
export function contextEntries(
  contexts: readonly CytosineContextLevel[],
): FieldPredicate[] {
  return EVERY_CONTEXT.every(level => contexts.includes(level))
    ? []
    : [{ field: CONTEXT, oneOf: [...contexts] }]
}

/** The `code` entries drawing `codes`; every code while unset or empty. */
export function codeEntries(codes: readonly string[] | undefined) {
  return codes?.length ? [{ field: CODE, oneOf: [...codes] }] : undefined
}

/** The `probability` entries writing `floor`; none at the default. */
export function probabilityEntries({ min, strict }: Floor) {
  const { probability } = DEFAULT_BASES_FILTER
  return min === probability.min && strict === probability.strict
    ? undefined
    : [{ field: PROBABILITY, [strict ? 'gt' : 'gte']: min }]
}

/** The `pileup.bases.filter` entries the per-base layer cannot apply. */
export function basesFilterProblems(filter: unknown) {
  return basesEntryProblems(predicatesOf(filter))
}
