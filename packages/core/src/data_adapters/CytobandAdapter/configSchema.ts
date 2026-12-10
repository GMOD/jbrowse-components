import {
  ConfigurationSchema,
  expandUriShorthand,
} from '../../configuration/index.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config CytobandAdapter
 * Reads an assembly's cytoband file, which the linear genome view draws as
 * ideogram banding in its overview bar. The view menu's "Show → Open cytoband
 * track" opens the same file as a feature track colored by stain.
 *
 * #example
 * Goes on an ASSEMBLY, under `cytobands`. It draws the ideogram banding in the
 * linear genome view's overview bar:
 * ```js
 * {
 *   name: 'hg38',
 *   sequence: {
 *     type: 'ReferenceSequenceTrack',
 *     trackId: 'hg38-ReferenceSequenceTrack',
 *     adapter: {
 *       type: 'BgzipFastaAdapter',
 *       uri: 'https://example.com/hg38.fa.gz',
 *     },
 *   },
 *   cytobands: {
 *     adapter: {
 *       type: 'CytobandAdapter',
 *       uri: 'https://example.com/hg38.cytoBand.txt.gz',
 *     },
 *   },
 * }
 * ```
 */

const configSchema = ConfigurationSchema(
  'CytobandAdapter',
  {
    /**
     * #slot
     * location of a UCSC-style `cytoBand.txt` (`chrom start end name
     * gieStain`), which draws the ideogram banding in the view's overview bar.
     * May be gzipped. Configured on an assembly.
     */
    cytobandLocation: {
      type: 'maybeFileLocation',
    },
  },
  {
    explicitlyTyped: true,
    closed: true,
    // desktop's open-sequence dialog wrote the plural through v4.3
    retired: { cytobandsLocation: cytobandLocation => ({ cytobandLocation }) },

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config:
     * ```json
     * {
     *   "type": "CytobandAdapter",
     *   "uri": "yourfile.bed"
     * }
     * ```
     */
    preProcessSnapshot: snap => expandUriShorthand(snap, 'cytobandLocation'),
  },
)

export interface CytobandAdapterConfig extends Instance<typeof configSchema> {}

export default configSchema
