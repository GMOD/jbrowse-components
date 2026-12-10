import { ConfigurationSchema, fillLocations } from '@jbrowse/core/configuration'

import type { Instance } from '@jbrowse/mobx-state-tree'

// `uri` is the shorthand for the anchor `.blocks` file only; the per-column
// `bedLocations` array has no default naming convention, so it stays explicit,
// though an entry may be written as its path alone
export function normalizeSnapshot(snap: Record<string, unknown>) {
  const { bedLocations } = snap
  const beds =
    Array.isArray(bedLocations) &&
    bedLocations.some(bed => typeof bed === 'string')
      ? {
          ...snap,
          bedLocations: bedLocations.map(bed =>
            typeof bed === 'string'
              ? { uri: bed, locationType: 'UriLocation' }
              : bed,
          ),
        }
      : snap
  return beds.uri
    ? fillLocations(beds, {
        mcscanBlocksLocation: { uri: beds.uri, baseUri: beds.baseUri },
      })
    : beds
}

/**
 * #config MCScanBlocksAdapter
 * #trackType SyntenyTrack
 * #fileFormat synteny | MCScan blocks | Multi-genome, reference-anchored; also needs one BED per assembly
 * Loads a multi-genome MCScan (jcvi) `.blocks` file: a reference-anchored,
 * tab-delimited table where column 0 is a reference gene and each further
 * column is that gene's ortholog in another genome (`.` = no ortholog),
 * produced by `jcvi.compara.synteny mcscan` + `jcvi.formats.base join`.
 *
 * A `.blocks` file describes N genomes at once, so one track backs every band of
 * a multi-way view: the synteny view tells the adapter which pair each band
 * draws, deriving that pair's gene links from the two matching columns. When
 * neither column is the reference the link is transitive (both orthologous to
 * the same reference gene) rather than a direct alignment. Every genome
 * `blockAssemblies` names is available that way unless `assemblyNames` narrows
 * it, and listing just two assemblies there pins the track to that pair.
 *
 * Somewhere that names no pair, such as the track shown in a plain linear
 * genome view or the "Linear synteny view" launcher asking what a
 * locus aligns to, gets every pair the track declares at once, one set of links
 * per other genome. Group the display by mate assembly to read them as a lane
 * apiece.
 *
 * A gene pair the table names on several rows draws once. Both ordinary table
 * shapes repeat one: a reference-anchored table names a transitive pair again
 * through each reference gene anchoring it, and an orthogroup table expanded a
 * copy at a time names every pair not touching that duplication once per row.
 *
 * See the [ortholog tables tutorial](/docs/tutorials/multiway_synteny_grape_peach_cacao), which
 * covers building the table from jcvi, OrthoFinder, reciprocal best hits or
 * MCScanX, and stacking the genomes in one view.
 *
 * #gotcha `blockAssemblies` and `bedLocations` are positional against the
 * table's own columns, which is not necessarily the order `assemblyNames`
 * lists or the order the genomes were given to whatever wrote the table. Get
 * it wrong and every gene is looked up in another genome's BED; the track
 * fails with the column order named, rather than drawing empty. The table
 * has no coordinates, so the adapter places each gene by matching its id
 * against column 4 of its column's BED, byte for byte. One column whose BED places none of its
 * ids fails the track naming that column, since the rest still resolve and
 * only the bands touching that genome would have been empty. BED column 1 has
 * to match the assembly's reference sequence names, which is the one mismatch
 * that still draws nothing rather than erroring.
 *
 * #example
 * `uri` is the shorthand for the anchor `.blocks` file, and each BED is its
 * path:
 * ```js
 * {
 *   type: 'MCScanBlocksAdapter',
 *   uri: 'grape.blocks',
 *   blockAssemblies: ['grape', 'peach', 'cacao'],
 *   bedLocations: ['grape.bed', 'peach.bed', 'cacao.bed'],
 * }
 * ```
 * A table whose columns are in the track's `assemblyNames` order, as
 * `orthologs2jbrowse orthofinder` writes them in `--bed` order, can leave
 * `blockAssemblies` out:
 * ```js
 * {
 *   type: 'SyntenyTrack',
 *   trackId: 'wheat_orthogroups',
 *   assemblyNames: ['tauschii', 'wheat', 'durum'],
 *   adapter: {
 *     type: 'MCScanBlocksAdapter',
 *     uri: 'tauschii.blocks.gz',
 *     bedLocations: ['tauschii.bed.gz', 'wheat.bed.gz', 'durum.bed.gz'],
 *   },
 * }
 * ```
 */
const MCScanBlocksAdapter = ConfigurationSchema(
  'MCScanBlocksAdapter',
  {
    /**
     * #slot
     * location of the `.blocks` table: column 0 is a reference gene and each
     * further column is that gene's ortholog in another genome, `.` where there
     * is none. `blockAssemblies` names the columns and `bedLocations` resolves
     * each column's gene names to coordinates.
     */
    mcscanBlocksLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/mcscan.blocks',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * one assembly name per column of the blocks file, in column order
     * (column 0 is the reference); unset, the track's `assemblyNames`. A genome
     * may hold several columns, which is
     * what `jcvi mcscan` writes above `--iter=1` (a column per chain of synteny
     * blocks, so a duplicated region is a further column of the same genome)
     * and what a self-comparison is; every column of a genome is drawn, so a
     * gene with two copies in its mate draws a link to each
     */
    blockAssemblies: {
      type: 'stringArray',
      defaultValue: [],
    },
    /**
     * #slot
     * one BED per column of the blocks file, as a path or a fileLocation,
     * parallel to blockAssemblies, resolving that column's gene ids to
     * coordinates
     */
    bedLocations: {
      type: 'frozen',
      defaultValue: [],
    },
    /**
     * #slot
     * the assemblies this track can render, to narrow it below what the table
     * describes: two entries pin it to a single pair. Unset (the default) is
     * every genome `blockAssemblies` names, so one track backs every band of a
     * multi-way view and the view picks each band's pair. Every entry must
     * appear in blockAssemblies. A genome spanning several columns is named
     * once here, not once per column
     */
    assemblyNames: {
      type: 'stringArray',
      defaultValue: [],
    },
    /**
     * #slot
     * names for the extra columns that follow the gene columns, in order, so
     * an ortholog table can hold per-link measurements the format has no
     * column for: `["identity", "dn", "ds", "goc_score"]` reads column N as
     * `identity` where N is `blockAssemblies.length`. Each becomes a feature
     * attribute, so it shows in the detail panel, and `dn`/`ds` are what the
     * synteny view's `Color by value → dN/dS` reads. A cell of `.`, `NA`, `NULL` or
     * empty is a missing value rather than a zero. A column of text, an
     * ancestral linkage group or an orthogroup label say, is kept as text and
     * `Color by value → <column>` paints one color per distinct label; a column
     * named `color` holding CSS colors is what that mode paints a label with
     * when the file has one.
     *
     * These describe the row. On a two-genome table a row is one link, which is
     * what makes a per-link measurement meaningful; on an N-genome table a row
     * is an orthogroup spanning several pairs, so only a value that describes
     * the whole group belongs there
     */
    attributeColumns: {
      type: 'stringArray',
      defaultValue: [],
    },
  },
  {
    explicitlyTyped: true,
    closed: true,
    preProcessSnapshot: normalizeSnapshot,
  },
)

export type MCScanBlocksAdapterConfig = Instance<typeof MCScanBlocksAdapter>

export default MCScanBlocksAdapter
