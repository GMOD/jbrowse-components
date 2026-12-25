import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import { pedigreeAdapterConfigSchemaFields } from '../shared/pedigreeAdapterConfigSchemaFields.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'vcfLocation')
}

/**
 * #config VcfAdapter
 * #trackType VariantTrack
 * #fileFormat variants | VCF (plain) | Loaded entirely into memory; for small files
 * Reads a VCF, or a BCF, that has no index. The adapter loads the whole file
 * into memory, so use `VcfTabixAdapter` or `BcfAdapter` for large files.
 *
 * #example
 * ```js
 * {
 *   type: 'VcfAdapter',
 *   uri: 'https://example.com/variants.vcf',
 * }
 * ```
 */

const VcfAdapter = ConfigurationSchema(
  'VcfAdapter',
  {
    /**
     * #slot
     * location of the VCF file. May be gzipped, or a BCF; it is read and parsed
     * in full on first use, so the whole call set has to fit in memory.
     */
    vcfLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.vcf',
        locationType: 'UriLocation',
      },
    },
    ...samplesTsvAdapterConfigSchemaFields,
    ...pedigreeAdapterConfigSchemaFields,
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
     *   "type": "VcfAdapter",
     *   "uri": "yourfile.vcf"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export type VcfAdapterConfig = Instance<typeof VcfAdapter>

export default VcfAdapter
