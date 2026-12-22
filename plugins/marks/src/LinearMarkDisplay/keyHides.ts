import { colorEntryReader } from '@jbrowse/core/util/markEncoding'

import type { ColorSource } from './markColor.ts'
import type { FeatureTable } from '@jbrowse/core/util/featureTable'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type { MarkColorEncoding } from '@jbrowse/core/util/markEncoding'

export function hiddenEntriesOf(
  color: ColorSource | undefined,
): readonly (string | number)[] {
  return color?.kind === 'categories' || color?.kind === 'identity'
    ? (color.hidden ?? [])
    : []
}

export function shownByKey(
  table: FeatureTable,
  color: MarkColorEncoding | undefined,
  hidden: readonly (string | number)[],
  jexl: JexlInstance,
) {
  const read =
    color !== undefined && hidden.length > 0
      ? colorEntryReader(table, color, jexl)
      : undefined
  const entries = new Set(hidden)
  return read && ((i: number) => !entries.has(read(i)))
}
