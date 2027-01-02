import { ConfigurationSchema, plotList } from '@jbrowse/core/configuration'
import { featureUtrsConfigSchema } from '@jbrowse/display-kit/featureUtrsConfigSchema'
import { legendConfigSchema } from '@jbrowse/display-kit/legendConfigSchema'
import { trackHeightConfigSchemaFields } from '@jbrowse/display-kit/trackHeightConfigSchemaFields'
import { types } from '@jbrowse/mobx-state-tree'
import { featureNameLabelConfigSchema } from '@jbrowse/plugin-features'
import { syntenyDataConfigSchema } from '@jbrowse/synteny-core'

import { syntenyOffscreenConfigSchema } from '../LinearSyntenyView/offscreenConfigSchema.ts'
import { geneEncodingConfigSchema } from './geneEncodingConfigSchema.ts'
import { laneRowsConfigSchema } from './laneRowsConfigSchema.ts'
import { laneTrackConfigSchema } from './laneTrackConfigSchema.ts'
import { ribbonsConfigSchema } from './ribbonsConfigSchema.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config MultiWaySyntenyDisplay
 * Draws a multi-genome `SyntenyTrack` in a linear genome view as one lane per
 * assembly, with ribbons joining each gene's placements in adjacent lanes.
 *
 * #example
 * A multi-genome `SyntenyTrack` listing this display first opens as lanes in
 * a linear genome view, each lane in its own genome's coordinates, with
 * ribbons connecting each gene's placements between adjacent lanes. The track
 * below reads an ortholog table;
 * [three or more genomes](/docs/config_guides/synteny_track#three-or-more-genomes)
 * configures alignment files too:
 * ```js
 * {
 *   type: 'SyntenyTrack',
 *   trackId: 'grape_peach_cacao',
 *   name: 'grape/peach/cacao orthologs',
 *   assemblyNames: ['grape', 'peach', 'cacao'],
 *   adapter: {
 *     type: 'MCScanBlocksAdapter',
 *     uri: 'grape.blocks',
 *     genomeColumns: [
 *       { assemblyName: 'grape', bedLocation: 'grape.bed' },
 *       { assemblyName: 'peach', bedLocation: 'peach.bed' },
 *       { assemblyName: 'cacao', bedLocation: 'cacao.bed' },
 *     ],
 *   },
 *   displays: [
 *     {
 *       type: 'MultiWaySyntenyDisplay',
 *       displayId: 'grape_peach_cacao-MultiWaySyntenyDisplay',
 *     },
 *   ],
 * }
 * ```
 *
 * The same display with a curated lane order, genes colored by ortholog
 * cluster, and ribbons colored by percent identity:
 * ```js
 * {
 *   type: 'SyntenyTrack',
 *   trackId: 'primate_synteny',
 *   name: 'Primate synteny',
 *   assemblyNames: ['hg38', 'panTro6', 'gorGor6', 'ponAbe3'],
 *   adapter: {
 *     type: 'MCScanBlocksAdapter',
 *     uri: 'hg38.blocks',
 *     genomeColumns: [
 *       { assemblyName: 'hg38', bedLocation: 'hg38.bed' },
 *       { assemblyName: 'panTro6', bedLocation: 'panTro6.bed' },
 *       { assemblyName: 'gorGor6', bedLocation: 'gorGor6.bed' },
 *       { assemblyName: 'ponAbe3', bedLocation: 'ponAbe3.bed' },
 *     ],
 *   },
 *   displays: [
 *     {
 *       type: 'MultiWaySyntenyDisplay',
 *       displayId: 'primate_synteny-MultiWaySyntenyDisplay',
 *       rows: { sort: ['panTro6', 'gorGor6', 'ponAbe3'] },
 *       encoding: { color: 'cluster' },
 *       ribbons: { encoding: { color: 'identity' } },
 *     },
 *   ],
 * }
 * ```
 */
export function configSchemaFactory() {
  return ConfigurationSchema(
    'MultiWaySyntenyDisplay',
    {
      /**
       * #slot encoding
       * The channels the gene glyphs paint through: `encoding.color`, their
       * fill.
       */
      encoding: geneEncodingConfigSchema,
      /**
       * #slot
       * The gene glyphs' UTR boxes, a [](/docs/config/featureutrs) object, as
       * on the canvas gene track. Unset, a UTR takes its gene's fill, and the
       * contrasting UTR blue where nothing sets one.
       */
      utrs: featureUtrsConfigSchema,
      /**
       * #slot data
       * What the fetch reads, a [](/docs/config/syntenydata) object:
       * `resolution` picks a tiered file's stored tier.
       */
      data: syntenyDataConfigSchema,
      /**
       * #slot rows
       * The lane order and the lanes drawn, which the Lanes menu, a header
       * drag and the lane picker write.
       */
      rows: laneRowsConfigSchema,
      /**
       * #slot ribbons
       * The bands joining each gene's placements in adjacent lanes:
       * `ribbons.encoding.color` paints them and `ribbons.mark.interpolate`
       * curves their sides.
       */
      ribbons: ribbonsConfigSchema,
      /**
       * #slot
       */
      laneGeneTracks: {
        type: 'stringArray',
        description:
          "the trackId of the gene track each lane draws, one per genome, or an entry spelling `{assembly}`, such as `{assembly}-ncbiRefSeq`, naming in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane whose genome no entry names draws the session's best-ranked annotation track for it, which on a config holding several gene sets per genome is whichever is declared first, a track added to the session only where the config has none, and never a BED track whose `geneHeuristic.enabled` is off. A named track may hold several genomes' genes, every one its `assemblyNames` lists, where no two share a contig name; where an empty `rows.kept` leaves lanes out, only the anchor lane takes that fallback, and lanes besides the anchor draw no gene names. A row whose type is no gene's, transcript's or CDS's, such as an enhancer's or a repeat's, draws nothing",
        defaultValue: [],
      },
      /**
       * #slot legend
       * The color key: every lane's drawn gene colors, or the anchor lane's
       * alone where every lane's are too many to list, and what
       * `ribbons.encoding.color` paints — the strand colors, the identity
       * ramp, or a column's labels — with each indel color `ribbons.indels`
       * paints. Derived from what is on screen, so an
       * `encoding.color` resolving to one color and a ribbon scale painting
       * nothing key nothing.
       */
      legend: legendConfigSchema,
      /**
       * #slot axis
       * Each lane's coordinate ticks, at one interval shared by every lane:
       * equal spacing between two lanes means equal bp-per-pixel, and a lane
       * whose ticks crowd together is zoomed out.
       */
      axis: ConfigurationSchema(
        'MultiWayLaneAxis',
        {
          /**
           * #slot axis.show
           */
          show: {
            type: 'boolean',
            defaultValue: true,
            description:
              "draw each lane's coordinate ticks, and the anchor's on its line beside each lane read against it; with this off, a hover on a lane's name is what gives the scale it is drawn at",
          },
        },
        { closed: true },
      ),
      /**
       * #slot offscreen
       * The marks on a lane's edge for what it matches out of view, a
       * [](/docs/config/syntenyoffscreen) object: a gene's other match, and
       * an alignment's other end where the ribbons are colored by category.
       */
      offscreen: syntenyOffscreenConfigSchema,
      /**
       * #slot labels
       * The names the display prints: each gene's, in a row under the genes,
       * and each lane's genome.
       */
      labels: ConfigurationSchema(
        'MultiWayLabels',
        {
          /**
           * #slot labels.name
           * Each gene's name, a [](/docs/config/featurenamelabel) object,
           * dropped where its neighbours leave it no room.
           */
          name: featureNameLabelConfigSchema,
          /**
           * #slot labels.lanes
           * Each lane's genome name.
           */
          lanes: ConfigurationSchema(
            'MultiWayLaneLabels',
            {
              /**
               * #slot labels.lanes.placement
               */
              placement: {
                type: 'stringEnum',
                model: types.enumeration('MultiWayLaneLabelPlacement', [
                  'above',
                  'overlay',
                ]),
                defaultValue: 'above',
                description:
                  "`above` prints each genome's header on a line over its genes: its name, loci and badges, and the window's span on the anchor's; `overlay` prints it over the gene row instead and leaves out the loci, keeping a lane's strand chip, shortened to `reversed` or `flipped`, which fits 12 px more per lane",
              },
            },
            { closed: true, plot: true },
          ),
        },
        { closed: true, plot: true },
      ),
      /**
       * #slot laneTracks
       * Strips of data every lane draws above its genes, top to bottom, each
       * from that genome's own track or computed from its sequence: GC
       * content as bars, repeats as a band of intervals, methylation as a
       * line. Their marks are `LinearMarkDisplay`'s, drawn on one scale
       * shared by every lane; experimental in v5 and may change.
       */
      laneTracks: plotList(types.array(laneTrackConfigSchema)),
      ...trackHeightConfigSchemaFields({ defaultHeight: 240 }),
    },
    {
      /**
       * #identifier
       */
      explicitIdentifier: 'displayId',
      explicitlyTyped: true,
      misnamed: { lanes: ['rows.sort', 'rows.kept'] },
    },
  )
}

export type MultiWaySyntenyDisplayConfigModel = ReturnType<
  typeof configSchemaFactory
>

export type MultiWaySyntenyDisplayConfig =
  Instance<MultiWaySyntenyDisplayConfigModel>
