import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { featureUtrsConfigSchema } from '@jbrowse/display-kit/featureUtrsConfigSchema'

import { featureGateConfigSchemaFields } from '../shared/featureGateConfigSchemaFields.ts'
import baseConfigSchemaFactory from './baseConfigSchema.ts'
import { featureContainersConfigSchema } from './featureContainersConfigSchema.ts'
import { featureDescriptionLabelConfigSchema } from './featureDescriptionLabelConfigSchema.ts'
import { featureNameLabelConfigSchema } from './featureNameLabelConfigSchema.ts'
import { featureSubfeatureLabelsConfigSchema } from './featureSubfeatureLabelsConfigSchema.ts'
import { featureTranscriptsConfigSchema } from './featureTranscriptsConfigSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config LinearBasicDisplay
 * #category display
 * Draws the genes and other features of a `FeatureTrack`, from a BED, GFF or
 * similar file. The display adds the gene-glyph slots (isoforms, UTRs,
 * chevrons) to the shared canvas base. `encoding.color` paints each
 * feature's fill and `utrs.encoding.color` its UTRs; the intron lines, chevrons and
 * strand arrows take the theme's stroke color.
 *
 * #example
 * A `FeatureTrack` with compact features on one row. `compactness` is
 * `normal`, `compact` or `superCompact`; `collapsed` packs every feature onto
 * one row and hides the labels:
 * ```js
 * {
 *   type: 'FeatureTrack',
 *   trackId: 'genes',
 *   name: 'Genes',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'Gff3TabixAdapter',
 *     uri: 'https://example.com/genes.gff3.gz',
 *   },
 *   displays: [
 *     {
 *       type: 'LinearBasicDisplay',
 *       displayId: 'genes-LinearBasicDisplay',
 *       height: 200,
 *       compactness: 'compact',
 *       collapsed: true,
 *     },
 *   ],
 * }
 * ```
 */
export default function configSchemaFactory(pluginManager?: PluginManager) {
  return ConfigurationSchema(
    'LinearBasicDisplay',
    {
      /**
       * #slot
       * Feature (GFF/BED) tracks are light text, and the tabix byte estimate
       * is block-granular (a small region still pulls whole BGZF blocks), so
       * a single gene can trip a tighter gate.
       */
      fetchSizeLimit: { type: 'number', defaultValue: 5_000_000 },
      /**
       * #slot
       * Only top-level features count, so a whole bacterial genome (~4,700
       * genes over 4.6 Mb, about 3 per pixel) draws without a click. The
       * variant display's records band keeps 1.
       */
      maxFeatureScreenDensity: {
        ...featureGateConfigSchemaFields.maxFeatureScreenDensity,
        defaultValue: 10,
      },
      /**
       * #slot
       * The UTR boxes, a [](/docs/config/featureutrs) object. Unset, a UTR
       * takes its transcript's fill, a feature's own BED itemRgb included
       * (matching UCSC's whole-item coloring), else a contrasting blue.
       */
      utrs: featureUtrsConfigSchema,
      /**
       * #slot labels
       * The text drawn beside each feature: the base's name and description,
       * and the names of its parts.
       */
      labels: ConfigurationSchema(
        'FeatureLabels',
        {
          /**
           * #slot labels.name
           * Each feature's name, a [](/docs/config/featurenamelabel) object.
           */
          name: featureNameLabelConfigSchema,
          /**
           * #slot labels.description
           * The line under each name, a
           * [](/docs/config/featuredescriptionlabel) object.
           */
          description: featureDescriptionLabelConfigSchema,
          /**
           * #slot labels.subfeatures
           * The names of a feature's parts, a
           * [](/docs/config/featuresubfeaturelabels) object.
           */
          subfeatures: featureSubfeatureLabelsConfigSchema,
        },
        { plot: true, closed: true },
      ),
      /**
       * #slot arrows
       * The arrow past the 3' end of a stranded feature.
       */
      arrows: ConfigurationSchema(
        'FeatureArrows',
        {
          /**
           * #slot arrows.show
           */
          show: {
            type: 'boolean',
            description:
              "draw an arrow past the 3' end of a stranded feature, pointing the way it reads",
            defaultValue: true,
          },
        },
        { closed: true },
      ),
      /**
       * #slot chevrons
       * The arrows on a feature's intron lines.
       */
      chevrons: ConfigurationSchema(
        'FeatureChevrons',
        {
          /**
           * #slot chevrons.show
           */
          show: {
            type: 'boolean',
            description:
              'draw chevrons on intron lines pointing the way the feature reads',
            defaultValue: true,
          },
        },
        { closed: true },
      ),
      /**
       * #slot geneBars
       * The bar a gene's name sits on, under its stacked transcripts.
       */
      geneBars: ConfigurationSchema(
        'FeatureGeneBars',
        {
          /**
           * #slot geneBars.show
           */
          show: {
            type: 'boolean',
            description:
              'draw a bar as long as the gene behind its name, for a gene whose transcripts or cleavage products each take a row; drawn only where the name is',
            defaultValue: false,
          },
        },
        { closed: true },
      ),
      /**
       * #slot
       * How a gene's isoforms are read, ranked and drawn, a
       * [](/docs/config/featuretranscripts) object.
       */
      transcripts: featureTranscriptsConfigSchema,
      /**
       * #slot
       * The top-level types whose children each stack on a separate row, a
       * [](/docs/config/featurecontainers) object.
       */
      containers: featureContainersConfigSchema,
    },
    {
      /**
       * #baseConfiguration
       */
      baseConfiguration: baseConfigSchemaFactory(pluginManager),
      explicitlyTyped: true,
    },
  )
}

// The schema type is what a state model factory annotates its `configSchema`
// param with, the only lever that narrows that model's config reads.
export type LinearBasicDisplayConfigModel = ReturnType<
  typeof configSchemaFactory
>
export type LinearBasicDisplayConfig = Instance<LinearBasicDisplayConfigModel>
