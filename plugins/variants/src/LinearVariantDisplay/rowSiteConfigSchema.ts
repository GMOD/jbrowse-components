import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config RowSite
 * #category display
 * One entry of the variant display's `rows.sites`: a record whose genotype
 * each sample takes as a row attribute named `field`, which `facet`,
 * `rows.color`, `rows.annotations` and `rows.filter` name as they name a
 * samples table's column. The values are genotypes with their alleles in
 * order (`0/1` for `0|1` and `1|0` alike) or `no call`; on haplotype rows,
 * the row's own allele, or `unphased`.
 *
 * #example
 * The rows banded by their genotype at the 1000 Genomes RHD deletion:
 * ```js
 * {
 *   type: 'LinearVariantDisplay',
 *   rows: { sites: [{ field: 'HGSV_1821', locus: 'chr1:25,265,081' }] },
 *   facet: { field: 'HGSV_1821', sort: ['1/1', '0/1', '0/0'] },
 * }
 * ```
 */
export const rowSiteConfigSchema = ConfigurationSchema(
  'RowSite',
  {
    /**
     * #slot
     */
    field: {
      type: 'string',
      defaultValue: '',
      description:
        'the row attribute the genotypes fill; where several records start at locus, the one with this ID is read',
    },
    /**
     * #slot
     */
    locus: {
      type: 'string',
      defaultValue: '',
      description: "the record's CHROM and POS, as chr1:25,265,081",
    },
    /**
     * #slot
     */
    ref: {
      type: 'string',
      defaultValue: '',
      description:
        "the record's REF, where several records start at locus and share an ID or have none, as deletions of two lengths do; empty matches any",
    },
    /**
     * #slot
     */
    alt: {
      type: 'string',
      defaultValue: '',
      description:
        "the record's ALT, comma-separated, where several records start at locus and share an ID or have none, as a site split into one record per ALT does; empty matches any",
    },
  },
  { closed: true },
)
