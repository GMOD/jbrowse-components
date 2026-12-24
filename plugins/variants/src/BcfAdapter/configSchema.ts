import {
  ConfigurationSchema,
  fillLocations,
  siblingUri,
} from '@jbrowse/core/configuration'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import { pedigreeAdapterConfigSchemaFields } from '../shared/pedigreeAdapterConfigSchemaFields.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return snap.uri
    ? fillLocations(snap, {
        bcfLocation: {
          uri: snap.uri,
          baseUri: snap.baseUri,
        },
        csiLocation: siblingUri(snap, '.csi'),
      })
    : snap
}

/**
 * #config BcfAdapter
 * #trackType VariantTrack
 * #fileFormat variants | BCF
 * #gotcha A BCF is not always the smaller file. It is for genotypes alone, but
 * 1000 Genomes calls carrying `AD`, `PL` and other fields per sample came out
 * 15% larger than the same records as bgzipped VCF.
 *
 * Reads BCF, the binary form of VCF, through the `.csi` index `bcftools index`
 * writes. A track over many samples draws sooner from a BCF than from a VCF,
 * since the genotypes need no text parsing.
 *
 * #example
 * The `uri` shorthand auto-resolves the `.csi` index:
 * ```js
 * {
 *   type: 'BcfAdapter',
 *   uri: 'https://example.com/variants.bcf',
 * }
 * ```
 */
const BcfAdapter = ConfigurationSchema(
  'BcfAdapter',
  {
    /**
     * #slot
     * location of the BCF, sorted by position and bgzip-compressed, as
     * `bcftools view -Ob` writes it.
     */
    bcfLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.bcf',
        locationType: 'UriLocation',
      },
    },

    /**
     * #slot
     * location of the index. Only needed when it is not named
     * `<file>.bcf.csi`, the name the `uri` shorthand assumes.
     */
    csiLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.bcf.csi',
        locationType: 'UriLocation',
      },
    },
    ...samplesTsvAdapterConfigSchemaFields,
    ...pedigreeAdapterConfigSchemaFields,
    /**
     * #slot
     * The same budget as `VcfTabixAdapter`.
     */
    fetchSizeLimit: {
      type: 'number',
      description:
        'size in bytes over which to display a warning to the user that too much data will be fetched',
      defaultValue: 5_000_000,
      advanced: true,
    },
  },
  {
    explicitlyTyped: true,
    closed: true,

    /**
     * #preProcessSnapshot
     *
     * preprocessor to allow minimal config, assumes yourfile.bcf.csi:
     *
     * ```json
     * {
     *   "type": "BcfAdapter",
     *   "uri": "yourfile.bcf"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export type BcfAdapterConfig = Instance<typeof BcfAdapter>

export default BcfAdapter
