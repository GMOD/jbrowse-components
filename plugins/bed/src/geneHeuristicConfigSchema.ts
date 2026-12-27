import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config BedGeneHeuristic
 * #category adapter
 * A BED adapter's `geneHeuristic`: whether a BED12 line whose blocks look like
 * exons is drawn as a gene with transcripts.
 *
 * #example
 * ```js
 * {
 *   type: 'FeatureTrack',
 *   trackId: 'duplications',
 *   name: 'Tandem duplications',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'BedTabixAdapter',
 *     uri: 'https://example.com/duplications.bed.gz',
 *     geneHeuristic: { enabled: false },
 *   },
 * }
 * ```
 */
export const geneHeuristicConfigSchema = ConfigurationSchema(
  'BedGeneHeuristic',
  {
    /**
     * #slot
     */
    enabled: {
      type: 'boolean',
      description:
        'Auto-detect BED12 features as gene/transcript structures. Turn off for files that have BED12-like structure but are not genes (e.g. tandem duplications)',
      defaultValue: true,
    },
  },
  { closed: true },
)

/** v4's name, for the `retired` of each adapter declaring `geneHeuristic` */
export const geneHeuristicRetired = {
  disableGeneHeuristic: (disabled: unknown) => ({
    geneHeuristic: { enabled: !disabled },
  }),
}
