import { pathSubject, printCondition } from '@jbrowse/jexl'

import {
  configuredJexlFilters,
  isExpressionFilterDisplay,
  writeJexlFilters,
} from '../../util/jexlFilters.ts'
import { ensureJexlPrefix } from '../../util/jexlStrings.ts'
import { getNotificationSink } from '../../util/sessionServices.ts'
import { valueAt } from './util.ts'

import type { MenuItem } from '../../ui/MenuTypes.ts'
import type { ExpressionFilterDisplay } from '../../util/jexlFilters.ts'
import type { FieldActions } from '../types.tsx'

const MAX_LABEL_VALUE = 30

/** The first of a track's displays whose `filter` takes jexl expressions. */
export function jexlFilterDisplay(track?: { displays: readonly unknown[] }) {
  return track?.displays.find(isExpressionFilterDisplay)
}

/**
 * "Show only" and "Hide" items for one feature attribute's value, and "Show
 * only ≥" for a number. Each appends a filter line to the display and offers
 * an undo.
 */
export function filterByValueItems(
  display: ExpressionFilterDisplay,
  path: string[],
  value: unknown,
): MenuItem[] {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return []
  }
  const field = path.join('.')
  const text = String(value)
  const shown =
    text.length > MAX_LABEL_VALUE ? `${text.slice(0, MAX_LABEL_VALUE)}…` : text
  const add = (op: '==' | '!=' | '>=') => () => {
    const previous = configuredJexlFilters(display)
    const line = printCondition({
      subject: pathSubject('feature', path),
      op,
      value,
    })
    writeJexlFilters(display, [...previous, ensureJexlPrefix(line)])
    getNotificationSink(display).notify('Filter added', 'info', {
      name: 'Undo',
      onClick: () => {
        writeJexlFilters(display, previous)
      },
    })
  }
  return [
    { label: `Show only ${field} = ${shown}`, onClick: add('==') },
    { label: `Hide ${field} = ${shown}`, onClick: add('!=') },
    ...(typeof value === 'number'
      ? [{ label: `Show only ${field} ≥ ${shown}`, onClick: add('>=') }]
      : []),
  ]
}

/**
 * Filter items for each row, built from the value at the row's path in the
 * feature as the worker holds it. A `formatDetails` callback may have
 * rewritten what the row shows, and a row only a callback adds has nothing
 * to filter on.
 */
export function rawValueFilterActions(
  display: ExpressionFilterDisplay,
  raw: Record<string, unknown>,
): FieldActions {
  return path => filterByValueItems(display, path, valueAt(path, raw))
}
