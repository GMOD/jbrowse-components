import {
  ConfigurationSchema,
  tabixIndexSchema,
} from '@jbrowse/core/configuration'

import {
  mafAdapterConfigSchemaFields,
  retiredMafAdapterSpellings,
} from '../util/mafAdapterConfigSchemaFields.ts'
import { expandMafShorthand, tabixIndexSlot } from '../util/mafShorthand.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config MafTabixAdapter
 * #trackType MafTrack
 * #fileFormat maf | MAF (tabix)
 * Multiple alignment format converted to a bgzipped, tabix-indexed BED. The
 * `treeLocation` newick tree orders and labels the species rows; `refSample`
 * names the MAF's reference row when its sample id differs from the assembly
 * name.
 *
 * #example
 * ```js
 * {
 *   type: 'MafTabixAdapter',
 *   bedGzLocation: { uri: 'https://example.com/multiz.bed.gz' },
 *   index: { location: { uri: 'https://example.com/multiz.bed.gz.tbi' } },
 *   treeLocation: { uri: 'https://example.com/multiz.nh' },
 * }
 * ```
 */

const configSchema = ConfigurationSchema(
  'MafTabixAdapter',
  {
    /**
     * #slot
     * location of the bgzip-compressed BED that `maf2bed` writes from a MAF:
     * one line per alignment block, with every species' aligned bases packed
     * into the last column.
     */
    bedGzLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.bed.gz',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * the sample id of the MAF's reference row, spelled as it appears in the
     * file's `s` lines (the `hg38` of `hg38.chr1`): a MAF species id, not a
     * JBrowse assembly name. Set it when that differs from the assembly name;
     * left empty, the reference row is the one named like the queried
     * assembly, else the block's first species.
     */
    refSample: {
      type: 'string',
      defaultValue: '',
    },
    /**
     * #slot
     * The tabix index location and its kind. The `uri` shorthand derives
     * both, so a config using it states neither.
     */
    index: tabixIndexSchema(),
    ...mafAdapterConfigSchemaFields({
      summaryAdapter:
        "optional swappable sub-adapter (a BedTabixAdapter over a maf2bed --summary BED, or a BigBedAdapter over UCSC bigMafSummary.bb) used for cheap zoom-out rendering; leave it unset to disable. A tabix MAF holds every species' bases on one line, so a wide read downloads the whole alignment and the byte gate blocks it; without this slot the track has no zoom-out path",
    }),
  },
  {
    explicitlyTyped: true,
    closed: true,
    retired: {
      ...retiredMafAdapterSpellings,
      refAssemblyName: (refSample: unknown) => ({ refSample }),
    },
    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config, assumes tbi index at
     * yourfile.bed.gz.tbi:
     *
     * ```json
     * {
     *   "type": "MafTabixAdapter",
     *   "uri": "yourfile.bed.gz",
     *   "samples": ["sample1", "sample2"]
     * }
     * ```
     */
    preProcessSnapshot: snap =>
      expandMafShorthand(snap, 'bedGzLocation', tabixIndexSlot, [
        'csi',
        'index',
      ]),
  },
)

export type MafTabixAdapterConfig = Instance<typeof configSchema>

export default configSchema
