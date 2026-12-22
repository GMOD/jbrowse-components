---
id: featuresubfeaturelabels
title: FeatureSubfeatureLabels
description: "The feature display's labels.subfeatures, the names of a feature's parts: a gene's transcripts, a container's children, a polyprotein's cleavage products. collapsed draws none."
sidebar_label: Display setting -> FeatureSubfeatureLabels
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `features` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/features/src/LinearBasicDisplay/featureSubfeatureLabelsConfigSchema.ts).

The feature display's `labels.subfeatures`, the names of a feature's parts:
a gene's transcripts, a container's children, a polyprotein's cleavage
products. `collapsed` draws none. They read their own `field`, not
`labels.name`, so a gene named by `gene_name` does not print that name on
every isoform that also carries it.

## Example usage

```js
{
  type: 'LinearBasicDisplay',
  labels: {
    name: 'gene_name',
    subfeatures: { placement: 'below', field: 'transcript_name' },
  },
}
```

## Related links

- **Used by:** [LinearBasicDisplay](../linearbasicdisplay), as `labels.subfeatures`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-show">**show**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>true</code> | draw the names of a feature's parts |
| <span id="slot-placement">**placement**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('auto', 'below', 'overlay') = <code>'auto'</code> | `auto` names a polyprotein's cleavage products on their rows and no other part; `below` and `overlay` name every part, under its row or over it, except one whose name would run over a sibling's |
| <span id="slot-field">**field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>"jexl:get(feature,'name') &#124;&#124; get(feature,'id')"</code> | the field that names a feature's parts wherever they are named, in the label, the hover, menus and tables, such as `transcript_name`, or a `jexl:` expression over `feature`; a cleavage product reads its `product` first. The default reads the name, else the ID, as does an empty value: `show` is the off switch |
