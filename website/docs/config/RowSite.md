---
id: rowsite
title: RowSite
description: "One entry of the variant display's rows.sites: a record whose genotype each sample takes as a row attribute named field, which facet, rows.color, rows.annotations and rows.filter name as they name a…"
sidebar_label: Display setting -> RowSite
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `variants` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/variants/src/LinearVariantDisplay/rowSiteConfigSchema.ts).

One entry of the variant display's `rows.sites`: a record whose genotype
each sample takes as a row attribute named `field`, which `facet`,
`rows.color`, `rows.annotations` and `rows.filter` name as they name a
samples table's column. The values are genotypes with their alleles in
order (`0/1` for `0|1` and `1|0` alike) or `no call`; on haplotype rows,
the row's own allele, or `unphased`.

## Example usage

The rows banded by their genotype at the 1000 Genomes RHD deletion:

```js
{
  type: 'LinearVariantDisplay',
  rows: { sites: [{ field: 'HGSV_1821', locus: 'chr1:25,265,081' }] },
  facet: { field: 'HGSV_1821', sort: ['1/1', '0/1', '0/0'] },
}
```

## Related links

- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `rows.sites`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-field">**field**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the row attribute the genotypes fill; where several records start at locus, the one with this ID is read |
| <span id="slot-locus">**locus**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the record's CHROM and POS, as chr1:25,265,081 |
| <span id="slot-ref">**ref**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the record's REF, where several records start at locus and share an ID or have none, as deletions of two lengths do; empty matches any |
| <span id="slot-alt">**alt**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the record's ALT, comma-separated, where several records start at locus and share an ID or have none, as a site split into one record per ALT does; empty matches any |
