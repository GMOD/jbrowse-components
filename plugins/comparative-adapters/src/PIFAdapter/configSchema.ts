import {
  ConfigurationSchema,
  expandTabixShorthand,
  tabixIndexSchema,
} from '@jbrowse/core/configuration'

import { pafAttributeColumns } from '../pafAttributeColumns.ts'
import { pairwiseAssemblyFields } from '../pairwiseAssemblyFields.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandTabixShorthand(snap, 'pifGzLocation')
}

/**
 * #config PIFAdapter
 * #trackType SyntenyTrack
 * #fileFormat synteny | Indexed PAF (PIF) | Built by `jbrowse make-pif`; fetches only the visible region
 * Reads a tabix-indexed PAF (PIF) file, built by `jbrowse make-pif`, fetching
 * only the alignments in view, for large synteny datasets. The `uri`
 * shorthand auto-resolves the `.tbi` index (pass `csi: true` for a `.csi`
 * index).
 *
 * A two-genome file lists its assemblies as `[query, target]`. A file whose
 * sequence names carry each assembly's PanSN prefix (`sample#haplotype#contig`)
 * is read by name instead, as `PAFAdapter` reads one, when the config lists
 * three or more assemblies, sets `assemblyNameToPanSN`, or lists none. It may
 * then align any number of genomes, a complete all-vs-all or a star against
 * one reference, `assemblyNames` lists them in any order, and the synteny view
 * tells the adapter which pair each band draws. When every row targets one
 * assembly, or every row queries from one, the header names it as the star's
 * anchor, and a multi-way display composes its lanes' links through it.
 *
 * Registered in v4 as `PairwiseIndexedPAFAdapter`, which a config may still
 * say.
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
 * ```js
 * {
 *   type: 'PIFAdapter',
 *   uri: 'https://example.com/aln.pif.gz',
 *   queryAssembly: 'hg19',
 *   targetAssembly: 'hg38',
 * }
 * ```
 *
 * #example
 * A PanSN-named file aligning several genomes:
 * ```js
 * {
 *   type: 'PIFAdapter',
 *   uri: 'all_vs_all.pif.gz',
 *   assemblyNames: ['grape', 'peach', 'cacao'],
 * }
 * ```
 */
const PIFAdapter = ConfigurationSchema(
  'PIFAdapter',
  {
    ...pairwiseAssemblyFields,
    ...pafAttributeColumns,
    /**
     * #slot
     */
    pifGzLocation: {
      type: 'fileLocation',
      description: 'location of the tabix indexed PAF (pif)',
      defaultValue: {
        uri: '/path/to/data/file.pif.gz',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * bpPerPx threshold at which a view on "Level of detail: automatic" switches
     * from the per-row CIGAR tier (lowercase t/q prefix) to the coarse tier
     * (uppercase T/Q prefix), whose CIGAR is folded to its large indels. The
     * file has the last word: one with no coarse tier (make-pif --no-coarse)
     * serves the fine tier at every zoom, and a threshold below the `--coarse`
     * bound its `#pif` header states is raised to that bound, since below it the
     * coarse tier is served at zooms where the indels it folded away are wide
     * enough to see.
     */
    coarseBpPerPxThreshold: {
      type: 'number',
      defaultValue: 10000,
      advanced: true,
    },
    /**
     * #slot
     * The tabix index location and its kind. The `uri` shorthand derives
     * both, so a config using it states neither.
     */
    index: tabixIndexSchema(),
  },
  {
    explicitlyTyped: true,
    closed: true,

    /**
     * #preProcessSnapshot
     *
     *
     * preprocessor to allow minimal config, assumes file.pif.gz.tbi:
     * ```json
     * {
     *   "type": "PIFAdapter",
     *   "uri": "file.pif.gz",
     *   "queryAssembly": "hg19",
     *   "targetAssembly": "hg38"
     * }
     * ```
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export interface PIFAdapterConfig extends Instance<typeof PIFAdapter> {}

export default PIFAdapter
