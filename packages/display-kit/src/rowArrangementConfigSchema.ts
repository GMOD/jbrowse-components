import { ConfigurationSchema } from '@jbrowse/core/configuration'

import { rowAnnotationList } from './rowAnnotationConfigSchema.ts'
import { rowAxisConfigSchema } from './rowAxisConfigSchema.ts'
import { rowColorConfigSchema } from './rowColorConfigSchema.ts'
import { rowFilterList } from './rowPredicateConfigSchema.ts'
import { rowTreeConfigSchema } from './rowTreeConfigSchema.ts'

/**
 * The members naming a row by its name, which a reader's arrangement writes
 * and "Reset row order" returns, and which a write changing `Rows`' `field`
 * clears.
 */
export const ROW_ARRANGEMENT_MEMBERS = [
  'sort',
  'labels',
  'colors',
  'tree',
  'kept',
  'hidden',
] as const

/**
 * `snap[key]` as the list of strings it fills, a lone string or number read
 * as a list of one, as a launch arg `rows.sort=HG002` writes it, and `''` as
 * none. Anything else that is not a list is refused, naming `setting.key`.
 */
export function stringList(
  snap: Record<string, unknown>,
  key: string,
  setting: string,
) {
  const value = snap[key]
  const list =
    value === ''
      ? []
      : typeof value === 'string' || typeof value === 'number'
        ? [value]
        : value
  if (list !== undefined && !Array.isArray(list)) {
    throw new Error(`${setting}.${key} is a list`)
  }
  return Array.isArray(list) ? { [key]: list.map(String) } : {}
}

/**
 * `snap.annotations` as the list of channels it fills, a lone field or
 * channel object read as a list of one, as a launch arg
 * `rows.annotations=sex` writes it, and `''` as none.
 */
function annotationList(snap: Record<string, unknown>) {
  const { annotations } = snap
  return annotations === undefined || Array.isArray(annotations)
    ? {}
    : { annotations: annotations === '' ? [] : [annotations] }
}

/**
 * #config RowArrangement
 * #category display
 * The `rows` setting of a display whose rows are not the values of a field:
 * the MAF display's species rows. It holds the arrangement a reader gives the
 * rows, which every product writes as a session edit to this object: the
 * order, the labels, the pinned colors, the tree, the focus and the hidden
 * rows, each by row name; beside them `filter`, the rows shown by attribute,
 * `color`, the rows colored by an attribute, `annotations`,
 * the attributes drawn as color columns beside the labels, `subtitle`, an
 * attribute drawn as quieter text after each label, and `axis`, the guide that
 * draws the tree and the names. Writing it changes only the members stated.
 * [Rows](../rows) is this plus the `field` whose values each take a row.
 *
 * #example
 * ```js
 * {
 *   type: 'LinearMafDisplay',
 *   rows: { sort: ['mm10', 'hg38'], labels: { mm10: 'Mouse' }, axis: { tree: false } },
 * }
 * ```
 */
export const rowArrangementConfigSchema = ConfigurationSchema(
  'RowArrangement',
  {
    /**
     * #slot sort
     * The row order, as Vega-Lite's `sort` lists it: the rows listed lead, in
     * this order, and none is dropped. The rest keep the
     * order their source lists them in (a VCF's samples, a multi-BigWig's
     * subtracks), or sort, digits by magnitude, where the rows are values
     * found on features. A clustering run, the arrangement dialog and
     * "Sort rows here" all write it, and a run rotates its dendrogram towards
     * it rather than discarding it.
     */
    sort: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the row order: the rows listed lead, in this order; the rest keep their source's order (a VCF's samples, a multi-BigWig's subtracks), or sort where the rows are values found on features",
    },
    /**
     * #slot labels
     * A label drawn beside a row in place of its name, by name. Whether any
     * label draws is `rows.axis.labels`.
     */
    labels: {
      type: 'stringMap',
      defaultValue: {},
      description:
        'a label drawn beside a row in place of its name, by name; rows.axis.labels says whether labels draw',
    },
    /**
     * #slot tree
     * The dendrogram beside the rows, a [RowTree](../rowtree): newick, or
     * `{ newick, provenance }` where a clustering run wrote it beside the
     * order it produced, which a reorder that moves a row drops. Whether it
     * draws is `rows.axis.tree`. The rows follow a supplied tree's leaves,
     * then `rows.sort` for any rows the tree lacks, and the tree turns at its
     * nodes towards `rows.sort`. A `sort` that splits a clade places the rows
     * itself, and the tree hides until the order is reset. A leaf with no row
     * is left out, and a sample's leaf forks over its haplotype rows.
     */
    tree: rowTreeConfigSchema,
    /**
     * #slot colors
     * A color pinned on a row, by name, over whatever `rows.color` maps it
     * to, as `labels` pins its text: ggplot2's
     * `scale_*_manual(values = c(name = ...))`. The arrangement dialog's row
     * swatches write it. A row with none takes `rows.color`, else the file's
     * own color (MAF's `samples[].color`, a listed source's color), else the
     * palette where the rows share one panel.
     */
    colors: {
      type: 'stringMap',
      defaultValue: {},
      description:
        "a color pinned on a row, by name, over the color rows.color maps it to; a row with none takes rows.color, else the file's own color",
    },
    /**
     * #slot color
     * The rows colored by an attribute: a [RowColor](../rowcolor) channel
     * from a row field through a scale, `name` (each row) by default. Per-row
     * colors are `rows.colors`, which win over it.
     */
    color: rowColorConfigSchema,
    /**
     * #slot annotations
     * Extra color columns beside the row labels, one per row attribute (not
     * feature annotation), as ggtree's `gheatmap` and ComplexHeatmap's row
     * annotation draw them: a list of [RowAnnotation](../rowannotation)
     * entries, each a field or
     * `{ field, scale: { domain, range, unknown }, legend: { title } }`,
     * drawn in the order listed after the row's own color. Categorical
     * only: each value of the field takes a color the way `rows.color`
     * assigns one, a row with no value leaves a gap, a field no row has
     * draws nothing, and each column gets a legend titled `legend.title`,
     * else the field. An entry with no field, or on `name`, is refused, and
     * one on the `rows.color` field draws no column of its own, since the
     * row color is that column. On the variant display, and on wiggle under
     * a score gradient, `rows.color` draws as the first column. It
     * reorders no row, so under one tree several attributes read against
     * the same clusters. Like `filter` it names no row: "Reset row order"
     * and a write changing `field` keep it.
     */
    annotations: rowAnnotationList(),
    /**
     * #slot subtitle
     * The row attribute drawn after each row's label as quieter text, in
     * parentheses, smaller and in a muted color, as `HG02024 (daughter)`
     * under `relationship`. It annotates the current label, a `rows.labels`
     * entry included, and a haplotype row carries its sample's. A row
     * lacking the attribute draws none, and it draws only where the labels
     * do. Empty draws none; the variant display declares `relationship` as
     * its default ([VariantRows](../variantrows)), so `''` written there
     * turns it off.
     */
    subtitle: {
      type: 'string',
      defaultValue: '',
      description:
        "the row attribute drawn after each row's label as quieter text in parentheses, as HG02024 (daughter) under relationship; a row lacking it draws none, and empty draws none",
    },
    /**
     * #slot axis
     * The guide down the left of the rows, a [RowAxis](../rowaxis): whether
     * the tree and the row names draw, and the sidebar's width. What it draws
     * is `rows.tree` and `rows.labels`.
     */
    axis: rowAxisConfigSchema,
    /**
     * #slot filter
     * The rows shown by attribute: a list of [RowPredicate](../rowpredicate)
     * entries over a row attribute, each one a row must pass: a samples
     * table column on the variant and MAF displays
     * (`[{ field: 'population', oneOf: ['EUR', 'AFR'] }]`), a subtrack's field
     * such as `group` on wiggle, and `group`, which `rows.groups` derives, on
     * the mark displays. A row missing the attribute fails every test but
     * `noneOf` and `valid: false`. It narrows the rows before `kept`, and a
     * write changing `field` keeps it, since it names no row by its value; a
     * row's name goes in `kept`. `sample`, `sampleName`, `HP` and `source` name
     * a row and are refused, so a table column to filter by needs another
     * name. On the MAF display a species it drops leaves the coverage and
     * conservation bands too.
     */
    filter: rowFilterList(),
    /**
     * #slot kept
     * The rows shown, by name: a clade picked off the tree, or the rows one
     * key row stands for. It narrows the rows to those it names, after
     * `filter`; empty shows every row, and a list naming no current row shows
     * none, with a notice. Keyed: a write changing `field` clears it.
     */
    kept: {
      type: 'stringArray',
      defaultValue: [],
      description:
        'the rows shown, by name, narrowing the rows to those it names; empty shows every row, and a list naming no current row shows none',
    },
    /**
     * #slot hidden
     * The rows hidden, by name, whatever `filter` and `kept` say: a row
     * shows when `filter` admits it, `kept` is empty or names it, and
     * `hidden` does not name it. A sample's name hides its haplotype rows, and
     * a species' its copy rows. On the MAF display a hidden species leaves the
     * coverage and conservation bands too, the reference included, where
     * `alignments.reference.show: false` only stops drawing the reference.
     * Keyed: a write changing `field` clears it.
     */
    hidden: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the rows hidden, by name, whatever filter and kept say; a sample name hides its haplotype rows. On the MAF display a hidden species, the reference included, leaves the coverage and conservation numbers too, where alignments.reference.show: false only stops drawing the reference's row",
    },
  },
  {
    closed: true,
    plot: true,
    misnamed: { treeProvenance: 'tree.provenance' },
    preProcessSnapshot: snap => ({
      ...snap,
      ...stringList(snap, 'sort', 'rows'),
      ...stringList(snap, 'kept', 'rows'),
      ...stringList(snap, 'hidden', 'rows'),
      ...annotationList(snap),
    }),
  },
)
