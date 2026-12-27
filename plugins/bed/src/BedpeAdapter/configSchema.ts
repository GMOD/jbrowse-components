import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'bedpeLocation')
}

/**
 * #config BedpeAdapter
 * #trackType VariantTrack
 * #fileFormat variants | BEDPE | Paired/breakend records, e.g. SV calls or Hi-C loops
 * Reads BEDPE files of paired breakends, such as structural variant calls
 * within a single assembly. The SV type is read from a column headed `type`,
 * `svtype` or `svclass`, or from column 11 of a file with no such header.
 *
 * #example
 * ```js
 * {
 *   type: 'BedpeAdapter',
 *   uri: 'https://example.com/sv.bedpe',
 * }
 * ```
 */

const BedpeAdapter = ConfigurationSchema(
  'BedpeAdapter',
  {
    /**
     * #slot
     */
    bedpeLocation: {
      type: 'fileLocation',
      description:
        'can be plaintext or gzipped, not indexed so loaded into memory on startup',
      defaultValue: {
        uri: '/path/to/my.bedpe.gz',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     */
    columnNames: {
      type: 'stringArray',
      description: 'List of column names',
      defaultValue: [],
    },
  },
  {
    explicitlyTyped: true,
    closed: true,

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config:
     * ```json
     * {
     *   "type": "BedpeAdapter",
     *   "uri": "yourfile.bedpe.gz"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)
export type BedpeAdapterConfig = Instance<typeof BedpeAdapter>

export default BedpeAdapter
