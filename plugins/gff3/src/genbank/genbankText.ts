import { fetchAndMaybeUnzipText } from '@jbrowse/core/util'

import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'

/** A GenBank file's text. An older plasmid editor writes `37°C` as Latin-1 */
export function fetchGenbankText(
  loc: Parameters<typeof fetchAndMaybeUnzipText>[0],
  opts: BaseOptions,
  label?: string,
) {
  return fetchAndMaybeUnzipText(loc, opts, label, 'windows-1252')
}
