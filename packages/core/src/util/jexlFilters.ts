// own module, not the configuration barrel: that barrel re-exports modules
// which import this one, and a value import back into it is the cycle shape
// `openFeatureWidget` documents
import { isStateTreeNode } from '@jbrowse/mobx-state-tree'

import { setConf } from '../configuration/getConf.ts'
import { filterTakesExpressions } from '../configuration/plot.ts'
import { baseDisplayConfig } from './baseDisplayConfig.ts'
import { isExpressionEntry, predicatesOf } from './fieldPredicate.ts'
import { JEXL_PREFIX, ensureJexlPrefix, isJexl } from './jexlStrings.ts'

import type { AnyConfigurationModel } from '../configuration/types.ts'
import type { RetiredDisplayState } from '../pluggableElementTypes/DisplayType.ts'
import type { Reversible } from '../ui/filterMenuItems.ts'
import type { FieldPredicate } from './fieldPredicate.ts'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * A display whose `filter` list takes `jexl:` expressions (the feature,
 * variant and mark displays): what the "Filter by..." dialog, a feature's
 * Filter actions and "Edit plot..." edit, through the helpers below. The
 * session keeps a write as it keeps any track setting, so "Reset track
 * settings" returns it with the rest, and a write of the expressions keeps
 * the list's other entries.
 */
export interface ExpressionFilterDisplay extends IAnyStateTreeNode {
  configuration: AnyConfigurationModel
}

/** Whether `thing` is a display whose `filter` list takes expressions. */
export function isExpressionFilterDisplay(
  thing: unknown,
): thing is ExpressionFilterDisplay {
  return (
    isStateTreeNode(thing) &&
    'configuration' in thing &&
    isStateTreeNode(thing.configuration) &&
    filterTakesExpressions(thing.configuration as AnyConfigurationModel)
  )
}

/**
 * The `jexl:` expressions a `filter` list states, off the list node, a
 * snapshot or a config entry no schema has lifted.
 */
export function filterExpressionsOf(filter: unknown): string[] {
  return predicatesOf(filter)
    .filter(isExpressionEntry)
    .map(p => p.field)
}

/** The expressions the display's `filter` list holds. */
export function configuredJexlFilters(self: {
  configuration: AnyConfigurationModel
}): string[] {
  return filterExpressionsOf(self.configuration.filter)
}

/**
 * What the track's config declares for this display's expressions, before the
 * session wrote any, which "Clear all filters" returns to. Empty in a session
 * that keeps no base.
 */
export function baseJexlFilters(self: object): string[] {
  return filterExpressionsOf(baseDisplayConfig(self).filter)
}

/**
 * Writes `expressions` as the `filter` list's expression entries, after its
 * other entries, which stay as they were; undefined writes back what the
 * track's config declares.
 */
export function writeJexlFilters(
  self: { configuration: AnyConfigurationModel },
  expressions: readonly string[] = baseJexlFilters(self),
) {
  setConf(self.configuration, 'filter', [
    ...predicatesOf(self.configuration.filter).filter(
      p => !isExpressionEntry(p),
    ),
    ...expressions.map(e => ({ field: ensureJexlPrefix(e), equal: true })),
  ])
}

/**
 * The `Reversible` for the `filter` fields `selects` picks (ADR-204): the
 * count is how many differ from what the track's config declares, and the
 * clear writes the declared entries back, so a filter an admin declared is
 * never one the user narrowed. Both sides compare as written, before any
 * display's defaults merge in.
 */
export function filterFieldNarrowing(
  self: { configuration: AnyConfigurationModel },
  selects: (field: string) => boolean,
): Reversible {
  const written = predicatesOf(self.configuration.filter)
  const base = predicatesOf(baseDisplayConfig(self).filter)
  // the `jexl:` expressions count as one filter, as the dialog edits them
  const keyOf = (p: FieldPredicate) => (isJexl(p.field) ? JEXL_PREFIX : p.field)
  const serializedEntriesOn = (list: FieldPredicate[], key: string) =>
    JSON.stringify(list.filter(p => selects(p.field) && keyOf(p) === key))
  const moved = new Set(
    [...written, ...base]
      .filter(p => selects(p.field))
      .map(keyOf)
      .filter(
        key =>
          serializedEntriesOn(written, key) !== serializedEntriesOn(base, key),
      ),
  )
  const isMoved = (p: FieldPredicate) => selects(p.field) && moved.has(keyOf(p))
  return {
    count: moved.size,
    // off the list as it stands when run: "Clear all" runs one clear after
    // another, and the list this one read may be gone by then
    clear: () => {
      setConf(self.configuration, 'filter', [
        ...predicatesOf(self.configuration.filter).filter(p => !isMoved(p)),
        ...base.filter(isMoved),
      ])
    },
  }
}

/**
 * A v4 session's display-instance `jexlFiltersSetting`: the `filter` list's
 * expressions now, the retired state the canvas and single-sample variant
 * displays declare (ADR-168).
 */
export const retiredFilterState: RetiredDisplayState = {
  keys: ['jexlFiltersSetting'],
  lift: ({ jexlFiltersSetting }) =>
    Array.isArray(jexlFiltersSetting)
      ? {
          filter: jexlFiltersSetting.map(f => ensureJexlPrefix(String(f))),
        }
      : {},
}
