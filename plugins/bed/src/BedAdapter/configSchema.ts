import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'bedLocation')
}

/**
 * #config BedAdapter
 * #trackType FeatureTrack
 * #fileFormat feature | BED (plain) | Loaded entirely into memory; for small files
 * #gotcha Named BED columns past `name`/`score`/`strand` (`itemRgb`,
 * `thickStart`, ...) are only guaranteed for BED12 or a track with an
 * `autoSql`/`columnNames`. For a BED7-BED11 file JBrowse cannot know what the
 * extra columns mean, so it exposes them generically as `field6`, `field7`,
 * ... and `feature.itemRgb` reads as `undefined` in a jexl callback. Set
 * `columnNames` to refer to them by name. A `.narrowPeak` or `.broadPeak` file
 * needs neither: its columns are read as `signalValue`, `pValue`, `qValue` and
 * `peak`, the summit's offset from the start.
 *
 * Reads plain-text BED files. The adapter loads the whole file into memory, so
 * use `BedTabixAdapter` for large files.
 *
 * #example
 * ```js
 * {
 *   type: 'BedAdapter',
 *   uri: 'https://example.com/features.bed',
 * }
 * ```
 */

const BedAdapter = ConfigurationSchema(
  'BedAdapter',
  {
    /**
     * #slot
     */
    bedLocation: {
      type: 'fileLocation',
      description: 'path to bed file, also allows gzipped bed',
      defaultValue: {
        uri: '/path/to/my.bed.gz',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     */
    columnNames: {
      type: 'stringArray',
      description:
        "List of column names. A column named like a standard BED column is parsed as that column's type (chromStart numeric, blockSizes a numeric list); any other column is text",
      defaultValue: [],
    },
    /**
     * #slot
     */
    scoreColumn: {
      type: 'string',
      description: 'The column to use as a "score" attribute',
      defaultValue: '',
    },
    /**
     * #slot
     */
    autoSql: {
      type: 'string',
      description: 'The autoSql definition for the data fields in the file',
      defaultValue: '',
    },
    /**
     * #slot
     */
    refNameColumn: {
      type: 'number',
      description:
        'The 0-based number of the column holding the "refName" attribute',
      defaultValue: 0,
    },
    /**
     * #slot
     */
    startColumn: {
      type: 'number',
      description:
        'The 0-based number of the column holding the "start" attribute',
      defaultValue: 1,
    },
    /**
     * #slot
     */
    endColumn: {
      type: 'number',
      description:
        'The 0-based number of the column holding the "end" attribute. Set it to startColumn for a file with one position column (a GWAS or plink table), which is then read as 1-based',
      defaultValue: 2,
    },

    /**
     * #slot
     */
    disableGeneHeuristic: {
      type: 'boolean',
      description:
        'Disable the heuristic that auto-detects BED12 features as gene/transcript structures. Useful for files that have BED12-like structure but are not genes (e.g. tandem duplications)',
      defaultValue: false,
    },
    ...samplesTsvAdapterConfigSchemaFields,
  },
  {
    explicitlyTyped: true,
    closed: true,
    retired: {
      colRef: refNameColumn => ({ refNameColumn }),
      colStart: startColumn => ({ startColumn }),
      colEnd: endColumn => ({ endColumn }),
    },

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config:
     * ```json
     * {
     *   "type": "BedAdapter",
     *   "uri": "yourfile.bed"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)
export type BedAdapterConfig = Instance<typeof BedAdapter>

export default BedAdapter
