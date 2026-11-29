import { fetchAndMaybeUnzipText } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { FileLocation } from '@jbrowse/core/util/types'

// Reads a tab-separated alias file into rows of columns, dropping blank lines.
// Returns [] when no file is configured.
export async function readAliasRows(
  loc: FileLocation | undefined,
  pluginManager?: PluginManager,
  opts?: BaseOptions,
) {
  if (!loc) {
    return []
  }
  // fetchAndMaybeUnzipText rather than readFile('utf8') so the read reports byte
  // progress (readFile's utf8 path takes res.text(), which can't) and so a
  // gzipped chromAlias works. UCSC's chromAlias files are the slowest of the
  // four parallel assembly loads on a big assembly, so this is the one whose
  // progress the spinner most often ends up showing
  const text = await fetchAndMaybeUnzipText(
    openLocation(loc, pluginManager),
    opts,
    'Downloading chromosome aliases',
  )
  return text
    .split(/\n|\r\n|\r/)
    .filter(line => !!line.trim())
    .map(line => line.split('\t'))
}

const isComment = (cols: string[]) => !!cols[0]?.startsWith('#')

// The columns of the last `#` line, marker stripped, and the rows that are not
// comments. The marker belongs to the first column.
export function splitHeader(rows: string[][]) {
  return {
    header: rows
      .findLast(isComment)
      ?.map((col, i) => (i === 0 ? col.slice(1) : col).trim()),
    dataRows: rows.filter(cols => !isComment(cols)),
  }
}
