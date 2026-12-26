import { ConfigurationSchema } from './configurationSchema.ts'

/**
 * #config FormatDetails
 * #category root
 * Holds jexl callbacks that add, rewrite or hide fields in the feature-details
 * panel. Every track has this schema, and so does the root config as
 * `configuration.formatDetails`, which applies to every track at once. Where
 * both are set, the callbacks merge with the track's object over the session's,
 * so a track can override individual keys the global callback added, and
 * `maxDepth` takes the track's value when the track sets one.
 *
 * #example
 * On a track. The callback returns an object merged over the feature: a new key
 * adds a row, an existing key rewrites it, and `undefined` hides it. A bare URL
 * is turned into a link for you, so no `<a>` markup is needed:
 * ```js
 * {
 *   type: 'FeatureTrack',
 *   trackId: 'genes',
 *   name: 'Genes',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'Gff3TabixAdapter',
 *     uri: 'https://example.com/genes.gff.gz',
 *   },
 *   formatDetails: {
 *     feature: "jexl:{ncbi:'https://www.ncbi.nlm.nih.gov/gene/?term='+feature.name, phase:undefined}",
 *   },
 * }
 * ```
 */
export function FormatDetailsConfigSchemaFactory() {
  return ConfigurationSchema(
    'FormatDetails',
    {
      /**
       * #slot formatDetails.feature
       * callback returning an object of fields to merge onto the clicked feature.
       * `track` is the track's config, so one session-wide callback can link out
       * per assembly or name the track. A plain object works too, for fields
       * that are the same on every feature
       */
      feature: {
        type: 'frozen',
        description: 'adds extra fields to the feature details',
        defaultValue: {},
        contextVariable: ['feature', 'track'],
      },
      /**
       * #slot formatDetails.subfeatures
       * the same, applied to every subfeature the panel shows. `parent` is the
       * feature it sits in and `depth` how far down, 1 for a gene's transcript
       * and 2 for the transcript's exon, so a callback for one level tests it:
       * `jexl:depth == 1 ? {Transcript: feature.name} : {}`
       */
      subfeatures: {
        type: 'frozen',
        description: 'adds extra fields to the subfeatures of a feature',
        defaultValue: {},
        contextVariable: ['feature', 'parent', 'depth', 'track'],
      },
      /**
       * #slot formatDetails.show
       * false keeps the panel from opening, for a page that shows a feature its
       * own way. A click still selects the feature, which an embedded view
       * reports to `onFeatureSelect`. Off in the track or in the session is off
       */
      show: {
        type: 'boolean',
        description: 'open the feature details panel',
        defaultValue: true,
      },
      /**
       * #slot formatDetails.maxDepth
       * The number of subfeature card levels the panel renders. Unset means no
       * limit. A track's value wins over the session's
       */
      maxDepth: {
        type: 'maybeNumber',
        description:
          'hide subfeatures nested deeper than this, default no limit',
        advanced: true,
      },
    },
    // v4's cap on the levels `subfeatures` ran on; the callback reads `depth`
    { closed: true, retired: { depth: () => ({}) } },
  )
}
