import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { expandMcscanShorthand } from '../mcscanShorthand.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandMcscanShorthand(snap, 'mcscanAnchorsLocation')
}

/**
 * #config MCScanAnchorsAdapter
 * #trackType SyntenyTrack
 * #fileFormat synteny | MCScan anchors | Gene-level synteny; also needs one BED per assembly
 * Reads gene-level synteny from an MCScan (jcvi) `.anchors` file and the two
 * BED files that place its genes.
 *
 * See the [MCScan tutorial](/docs/tutorials/mcscan_synteny_grape_peach), and
 * [from MCScanX](/docs/config_guides/synteny_track#from-mcscanx) to convert an
 * MCScanX run into these files.
 *
 * Each pair has two fields a display can color and filter by, with nothing to
 * configure: `block`, the collinear block its `###` section puts it in
 * (`block0` is the file's first), and `blockSpan`, how many genes that block
 * spans on its shorter side, the measure `jcvi.compara.synteny screen
 * --minspan` keeps a block by. A file with no `###` lines has neither. The
 * multi-way synteny display draws each block as a pale band behind its gene
 * pairs.
 *
 * #gotcha The anchors file has no coordinates: the adapter places a gene by
 * matching its id against column 4 of a BED, byte for byte. A row naming a
 * gene neither BED has is dropped, so a partial mismatch draws fewer ribbons
 * than the file holds rather than erroring, and only a file where no row
 * resolves fails the track. Ids get mangled by isoform suffixes, by BLAST
 * truncating a FASTA header at the first space, and by jcvi stripping
 * suffixes unless run with `--no_strip_names`. BED column 1 has to match the
 * assembly's reference sequence names too, and a name the assembly does not
 * have draws nothing at all.
 *
 * #example
 * ```js
 * {
 *   type: 'MCScanAnchorsAdapter',
 *   uri: 'https://example.com/data.anchors',
 *   bed1: 'https://example.com/query.bed',
 *   bed2: 'https://example.com/target.bed',
 *   assemblyNames: ['hg19', 'hg38'],
 * }
 * ```
 */
const MCScanAnchorsAdapter = ConfigurationSchema(
  'MCScanAnchorsAdapter',
  {
    /**
     * #slot
     * location of the `.anchors` file from `python -m jcvi.compara.catalog
     * ortholog`: one line per anchor pair, naming a gene in each genome. The
     * gene names are resolved to coordinates through the two BED files.
     */
    mcscanAnchorsLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/mcscan.anchors',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * BED giving coordinates for the gene names in the anchors file's first
     * column, i.e. the query assembly's genes. Written by
     * `python -m jcvi.formats.gff bed`.
     */
    bed1Location: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/file.bed',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * BED giving coordinates for the gene names in the anchors file's second
     * column, i.e. the target assembly's genes.
     */
    bed2Location: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/file.bed',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * `[query, target]` — the assembly `bed1Location` describes, then the one
     * `bed2Location` describes. Getting the order backwards draws every link
     * against the wrong genome rather than erroring.
     */
    assemblyNames: {
      type: 'stringArray',
      defaultValue: [],
    },
  },
  {
    explicitlyTyped: true,
    closed: true,
    retired: { subadapters: () => ({}) },

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config:
     * ```json
     * {
     *   "type": "MCScanAnchorsAdapter",
     *   "uri": "file.anchors",
     *   "bed1": "bed1.bed",
     *   "bed2": "bed2.bed",
     *   "assemblyNames": ["hg19", "hg38"],
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export type MCScanAnchorsAdapterConfig = Instance<typeof MCScanAnchorsAdapter>

export default MCScanAnchorsAdapter
