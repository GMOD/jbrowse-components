import { ConfigurationSchema } from './configurationSchema.ts'

/**
 * #config FormatAbout
 * #category root
 * Holds jexl callbacks that add, rewrite or hide fields in a track's About
 * dialog. Every track has this schema, and so does the root config as
 * `configuration.formatAbout`, which applies to every track at once. Where both
 * are set the track's object is spread over the session's, so a track can
 * override individual keys the global callback added.
 *
 * #example
 * On a track. The callback's variable is `config`, not `feature`, since the
 * dialog shows the track's configuration and no feature:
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
 *   formatAbout: {
 *     uris: { show: false },
 *     config: "jexl:{Source:'GENCODE v44', adapter:undefined}",
 *   },
 * }
 * ```
 */
export function FormatAboutConfigSchemaFactory() {
  return ConfigurationSchema(
    'FormatAbout',
    {
      /**
       * #slot formatAbout.config
       * callback returning an object of fields to merge over the config shown
       */
      config: {
        type: 'frozen',
        description: 'formats configuration object in about dialog',
        defaultValue: {},
        contextVariable: ['config'],
      },

      /**
       * #slot formatAbout.uris
       * the file locations the dialog prints
       */
      uris: ConfigurationSchema(
        'FormatAboutUris',
        {
          /**
           * #slot formatAbout.uris.show
           * `false` leaves file locations out of the About dialog, for a
           * deployment that would rather not show users where the data sits.
           * Hides URIs and local paths alike, drops the "Copy config" button,
           * and suppresses the File info panel — a BAM's `@SQ UR:` and
           * `@PG CL:` lines are locations too. "Show ref names" stays, since it
           * exposes none. Locations show only where both tiers allow it, so a
           * track cannot turn back on what a session-wide `false` hides. It
           * hides the locations from the dialog only, not from `config.json`
           */
          show: { type: 'boolean', defaultValue: true },
        },
        { closed: true },
      ),
    },
    {
      closed: true,
      retired: {
        // v2.1.6's name for `config`, whose callback read a `conf` nothing passes
        conf: () => ({}),
        hideUris: hidden => ({ uris: { show: !hidden } }),
      },
    },
  )
}
