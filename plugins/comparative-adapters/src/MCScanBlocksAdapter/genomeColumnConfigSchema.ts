import { ConfigurationSchema } from '@jbrowse/core/configuration'

export const GENOME_COLUMN_NO_ASSEMBLY =
  "a genomeColumns entry needs an assemblyName, the genome its table column holds, as { assemblyName: 'grape', bedLocation: 'grape.bed' }"

/**
 * #config MCScanGenomeColumn
 * #category adapter
 * One entry of an MCScanBlocksAdapter's `genomeColumns`: the genome a column
 * of the `.blocks` table holds, and the BED that places that column's gene
 * ids.
 *
 * #example
 * ```js
 * { assemblyName: 'grape', bedLocation: 'grape.bed' }
 * ```
 */
const MCScanGenomeColumn = ConfigurationSchema(
  'MCScanGenomeColumn',
  {
    /**
     * #slot
     * the assembly whose gene ids this column of the table holds
     */
    assemblyName: {
      type: 'string',
      defaultValue: '',
      description: 'the assembly whose gene ids this column of the table holds',
    },
    /**
     * #slot
     * the BED placing this column's gene ids, matched against its column 4,
     * as a path or a fileLocation
     */
    bedLocation: {
      type: 'maybeFileLocation',
      description:
        "the BED placing this column's gene ids, matched against its column 4, as a path or a fileLocation",
    },
  },
  {
    closed: true,
    requires: [
      {
        id: 'genome-column-assembly',
        when: {},
        slots: ['assemblyName'],
        message: GENOME_COLUMN_NO_ASSEMBLY,
      },
    ],
    preProcessSnapshot: column =>
      typeof column.bedLocation === 'string'
        ? {
            ...column,
            bedLocation: {
              uri: column.bedLocation,
              locationType: 'UriLocation',
            },
          }
        : column,
  },
)

export default MCScanGenomeColumn
