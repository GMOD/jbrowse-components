import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { regionTooLargeConfigSchemaFields } from '@jbrowse/display-kit/regionTooLargeConfigSchemaFields'

import { baseLinearAlignmentsDisplayConfigSchema } from './baseConfigSchema.ts'
import { junctionsConfigSchema } from './junctionsConfigSchema.ts'
import { normalInsertSizeConfigSchema } from './normalInsertSizeConfigSchema.ts'
import { readsPileupConfigSchema } from './readsPileupConfigSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config LinearAlignmentsDisplay
 * #category display
 * Draws the reads of an `AlignmentsTrack` as a stack of bands: the coverage
 * histogram with the junction arcs over it, the read connections, and the
 * pileup. Each band is one object, `coverage`, `junctions`, `readConnections`
 * and `pileup`, holding whether it draws and its height; the settings every
 * band shares sit beside them: `filter`, one list of the read, junction and
 * connection tests, `unit`, `facet`, `sort`, `encoding` and `legend`.
 *
 * #example
 * Minimal BAM track — no display override needed for defaults. See the
 * [alignments track guide](/docs/config_guides/alignments_track) for all
 * adapter and display options:
 * ```js
 * {
 *   type: 'AlignmentsTrack',
 *   trackId: 'ngs_reads',
 *   name: 'NGS reads',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'BamAdapter', uri: 'https://example.com/sample.bam' },
 * }
 * ```
 *
 * #example
 * CRAM colored by CpG methylation (modBAM MM/ML tags). The `displayDefaults`
 * object shorthand applies settings without spelling out the display `type` or
 * `displayId` — equivalent to `displays: [{ type: 'LinearAlignmentsDisplay',
 * displayId: '...', pileup: ... }]`. See
 * [configuring displays](/docs/config_guides/tracks#configuring-displays):
 * ```js
 * {
 *   type: 'AlignmentsTrack',
 *   trackId: 'methylation',
 *   name: 'Methylation',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'CramAdapter', uri: 'https://example.com/sample.cram' },
 *   displayDefaults: {
 *     pileup: {
 *       bases: {
 *         show: true,
 *         encoding: { color: 'modifications' },
 *         unmodified: { show: true },
 *       },
 *     },
 *   },
 * }
 * ```
 *
 * #example
 * Long reads — taller track, split/chimeric reads connected by arcs, each
 * segment colored by its own mapping strand:
 * ```js
 * {
 *   type: 'AlignmentsTrack',
 *   trackId: 'long_reads',
 *   name: 'Long reads',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'BamAdapter', uri: 'https://example.com/longreads.bam' },
 *   displayDefaults: {
 *     height: 400,
 *     unit: 'chain',
 *     readConnections: { show: true },
 *   },
 * }
 * ```
 *
 * #example
 * RNA-seq — junction arcs placed to avoid crossings, labelled with their read
 * counts, keeping only splices of five reads or more with a canonical motif:
 * ```js
 * {
 *   type: 'AlignmentsTrack',
 *   trackId: 'rnaseq',
 *   name: 'RNA-seq',
 *   assemblyNames: ['hg38'],
 *   adapter: { type: 'BamAdapter', uri: 'https://example.com/rnaseq.bam' },
 *   displayDefaults: {
 *     coverage: { height: 80 },
 *     junctions: { placement: 'auto', labels: { show: true } },
 *     filter: [
 *       { field: 'junction.reads', gte: 5 },
 *       { field: 'junction.canonical', equal: true },
 *       { field: 'junction.class', equal: 'splice' },
 *     ],
 *   },
 * }
 * ```
 */
export const linearAlignmentsDisplayConfigSchema = ConfigurationSchema(
  'LinearAlignmentsDisplay',
  {
    ...regionTooLargeConfigSchemaFields,
    /**
     * #slot pileup
     * The stacked reads, with the per-base layer drawn over them,
     * whatever fills them: `bases: { show: true, encoding: { color:
     * "modifications" } }`, `"bisulfite"`, `"baseQuality"` or `"base"`.
     */
    pileup: readsPileupConfigSchema,
    /**
     * #slot junctions
     * The splice-junction arcs, drawn in the coverage band: `show`,
     * `height`, `placement` and `labels`; the `junction` filter fields
     * filter the junctions drawn.
     */
    junctions: junctionsConfigSchema,
    /**
     * #slot normalInsertSize
     * The insert sizes a proper pair counts as `normal`, from `min` to
     * `max` bp: shorter is `short`, longer `long`, under
     * `insertSizeAndOrientation`, on the reads, the connections and the
     * hover alike. Unset, each region's band is sampled from its pairs.
     */
    normalInsertSize: normalInsertSizeConfigSchema,
  },
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: baseLinearAlignmentsDisplayConfigSchema,
    explicitlyTyped: true,
  },
)

export default function configSchemaFactory(_pluginManager: PluginManager) {
  return linearAlignmentsDisplayConfigSchema
}

export type LinearAlignmentsDisplayConfigSchema =
  typeof linearAlignmentsDisplayConfigSchema

export type LinearAlignmentsDisplayConfigModel =
  Instance<LinearAlignmentsDisplayConfigSchema>
