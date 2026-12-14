import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { stringList } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'

import { GENE_GLYPH_DEFAULTS } from '../RenderFeatureDataRPC/renderConfig.ts'
import { GENE_GLYPH_MODES } from './transcriptMode.ts'

/**
 * #config FeatureTranscripts
 * #category display
 * The feature display's `transcripts`: which children read as a gene's
 * isoforms, the order they rank in, and how many of them draw. `field` names
 * the attribute holding a curated tag and `sort` the tag values that rank
 * first, in order, as a `facet` sorts; the isoforms past the list follow by
 * coding length. The first-ranked is the one transcript `mode:
 * 'representative'` draws, and the first kept when `auto` caps a gene at the
 * rows the track has.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearBasicDisplay',
 *   transcripts: {
 *     mode: 'representative',
 *     field: 'tag',
 *     sort: ['MANE Select', 'Ensembl_canonical'],
 *   },
 * }
 * ```
 */
export const featureTranscriptsConfigSchema = ConfigurationSchema(
  'FeatureTranscripts',
  {
    /**
     * #slot
     * How many of a gene's isoforms draw.
     */
    mode: {
      type: 'stringEnum',
      model: types.enumeration('transcriptsMode', [...GENE_GLYPH_MODES]),
      description:
        'how many of a gene\'s isoforms draw: "auto" collapses each gene to one transcript when zoomed out and trims the rest to what the track height holds, "all" draws every transcript and scrolls the surplus instead of trimming, "representative" draws one transcript per gene, the first by `sort`, else the longest coding',
      defaultValue: 'auto',
    },
    /**
     * #slot
     * Types the `geneLike` filter field counts beside every gene,
     * transcript and RNA type, and the fallback for recognizing a childless
     * transcript as one of a gene's isoforms. Not the isoform test: keying
     * that off this list dropped every `lnc_RNA` and `misc_RNA` isoform NCBI
     * hangs off a gene.
     */
    types: {
      type: 'stringArray',
      defaultValue: GENE_GLYPH_DEFAULTS.transcriptTypes,
      description:
        'types the geneLike filter field counts beside every gene, transcript and RNA type, and the fallback that recognizes a childless transcript as an isoform',
    },
    /**
     * #slot
     * The attribute holding an isoform's curated "this one represents the
     * gene" tag.
     */
    field: {
      type: 'string',
      defaultValue: GENE_GLYPH_DEFAULTS.canonicalTranscriptField,
      description:
        "the attribute holding an isoform's curated tag, such as MANE Select",
    },
    /**
     * #slot
     * The values of `field` that rank an isoform first, in order.
     */
    sort: {
      type: 'stringArray',
      defaultValue: GENE_GLYPH_DEFAULTS.canonicalTranscriptTags,
      description:
        'the values of field that rank an isoform first, in order; the rest follow coding isoforms by protein length, then the others by span',
    },
  },
  {
    closed: true,
    preProcessSnapshot: snap => ({
      ...snap,
      ...stringList(snap, 'sort', 'transcripts'),
    }),
  },
)
