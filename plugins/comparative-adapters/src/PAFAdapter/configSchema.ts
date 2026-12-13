import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'

import { pafAttributeColumns } from '../pafAttributeColumns.ts'
import { pairwiseAssemblyFields } from '../pairwiseAssemblyFields.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'pafLocation')
}

/**
 * #config PAFAdapter
 * #trackType SyntenyTrack
 * #fileFormat synteny | PAF | Loaded entirely into memory; convert to PIF for large alignments
 * Reads PAF pairwise alignment files, as written by minimap2 or wfmash, into
 * memory.
 *
 * A file whose sequence names carry each assembly's PanSN prefix
 * (`sample#haplotype#contig`) can be read by name, and is when the config lists
 * three or more assemblies, sets `assemblyNameToPanSN`, or lists none. It may
 * then align any number of genomes, a complete all-vs-all (`minimap2 all.fa
 * all.fa`, or the PGGB mapping step) or a star of many haplotypes against one
 * reference, and one track backs every synteny band of a multi-way view. The
 * view tells the adapter which pair a band draws, and the adapter strips the
 * PanSN prefix to recover each assembly's own refName. In a plain LGV the
 * track draws its assembly against every other sample in the file, so
 * `assemblyNames` need only list the assemblies you load. Otherwise the file is
 * a two-genome alignment read as `[query, target]`.
 *
 * #gotcha `assemblyNames` is `[query, target]`, which is the **reverse** of
 * the order minimap2 and nucmer take their inputs (`minimap2 target.fa
 * query.fa`). Getting it backwards draws every alignment against the wrong
 * assembly, and the adapter raises no error. Set the named `queryAssembly` and
 * `targetAssembly` fields instead and the ordering can't be misread.
 *
 * #gotcha Two assemblies with no `assemblyNameToPanSN` read by column, even
 * from PanSN names, as a two-genome pggb file needs. To read a two-genome
 * PanSN file by name, set `assemblyNameToPanSN`, e.g. `{ grape: 'grape',
 * peach: 'peach' }`.
 *
 * #gotcha A file read by name strips the PanSN prefix, so an assembly whose
 * own refNames keep it (`HG002#1#chr1`) draws nothing. Give that assembly
 * `refNameAliases` naming `chr1` as an alias of `HG002#1#chr1`.
 *
 * #example
 * A PAF has no index, but it needs the query and target assembly names (query
 * first):
 * ```js
 * {
 *   type: 'PAFAdapter',
 *   uri: 'https://example.com/aln.paf',
 *   queryAssembly: 'hg19',
 *   targetAssembly: 'hg38',
 * }
 * ```
 *
 * #example
 * A PanSN-named file aligning several genomes:
 * ```js
 * {
 *   type: 'PAFAdapter',
 *   uri: 'all_vs_all.paf.gz',
 *   assemblyNames: ['grape', 'peach', 'cacao'],
 * }
 * ```
 */
const PAFAdapter = ConfigurationSchema(
  'PAFAdapter',
  {
    ...pairwiseAssemblyFields,
    ...pafAttributeColumns,
    /**
     * #slot
     * location of the PAF file (minimap2, wfmash, and similar). May be gzipped.
     * There is no index, so the whole alignment is read into memory — convert
     * anything large with `jbrowse make-pif` and use the `PIFAdapter`
     * instead.
     */
    pafLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/file.paf',
        locationType: 'UriLocation',
      },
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
     *   "type": "PAFAdapter",
     *   "uri": "file.paf.gz",
     *   "queryAssembly":"hg19",
     *   "targetAssembly":"hg38"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export interface PAFAdapterConfig extends Instance<typeof PAFAdapter> {}

export default PAFAdapter
