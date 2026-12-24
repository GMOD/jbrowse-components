import { openLocation } from '@jbrowse/core/util/io'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { FileLocation } from '@jbrowse/core/util/types'

export function readOptionalMetadata(
  loc: FileLocation | undefined,
  pm: PluginManager | undefined,
) {
  return loc ? openLocation(loc, pm).readFile('utf8') : null
}
