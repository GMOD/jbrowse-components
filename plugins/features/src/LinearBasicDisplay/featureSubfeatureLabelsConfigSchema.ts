import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import { SUBFEATURE_LABEL_PLACEMENTS } from '../RenderFeatureDataRPC/displayModes.ts'
import { FEATURE_NAME_FIELD } from '../RenderFeatureDataRPC/featureNameField.ts'

/**
 * #config FeatureSubfeatureLabels
 * #category display
 * The feature display's `labels.subfeatures`, the names of a feature's parts:
 * a gene's transcripts, a container's children, a polyprotein's cleavage
 * products. `collapsed` draws none. They read their own `field`, not
 * `labels.name`, so a gene named by `gene_name` does not print that name on
 * every isoform that also carries it.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearBasicDisplay',
 *   labels: {
 *     name: 'gene_name',
 *     subfeatures: { placement: 'below', field: 'transcript_name' },
 *   },
 * }
 * ```
 */
export const featureSubfeatureLabelsConfigSchema = ConfigurationSchema(
  'FeatureSubfeatureLabels',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description: "draw the names of a feature's parts",
    },
    /**
     * #slot
     */
    placement: {
      type: 'stringEnum',
      model: types.enumeration('SubfeatureLabelPlacement', [
        ...SUBFEATURE_LABEL_PLACEMENTS,
      ]),
      defaultValue: 'auto',
      description:
        "`auto` names a polyprotein's cleavage products on their rows and no other part; `below` and `overlay` name every part, under its row or over it, except one whose name would run over a sibling's",
    },
    /**
     * #slot
     */
    field: {
      type: 'featureField',
      defaultValue: FEATURE_NAME_FIELD,
      description:
        "the field that names a feature's parts wherever they are named, in the label, the hover, menus and tables, such as `transcript_name`, or a `jexl:` expression over `feature`; a cleavage product reads its `product` first. The default reads the name, else the ID, as does an empty value: `show` is the off switch",
    },
  },
  { closed: true, plot: true },
)
