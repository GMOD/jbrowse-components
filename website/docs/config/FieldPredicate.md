---
id: fieldpredicate
title: FieldPredicate
description: "One entry of a filter list, Vega-Lite's field predicate: the field of each record and the tests its value must pass, every one given. A filter list admits a record that passes every entry."
sidebar_label: Display setting -> FieldPredicate
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/fieldPredicateConfigSchema.ts).

One entry of a `filter` list, Vega-Lite's field predicate: the `field` of
each record and the tests its value must pass, every one given. A `filter`
list admits a record that passes every entry. A value is missing when it is
absent, empty, or a VCF's `.`; `valid: false` selects exactly those. A
comparison reads the value as a number, so a missing value and text that
is no number both fail it.

An entry whose every written test is `null` or one this release does not
know loads as no entry at all, with a warning: R's `NA` and Python's `None`
write `null`, and a bare `{ field }` would remove that field's defaults.

A `field` written `jexl:` is computed per feature, on the feature, variant
and mark displays' lists, and a bare string entry is one that must hold:
`"jexl:feature.score > 100"` is `{ field: "jexl:feature.score > 100",
equal: true }`. Every other list refuses one, since nothing computes it.

## Example usage

```js
filter: [{ field: 'length', gte: 10000 }, { field: 'identity', gte: 0.9 }]
```

```js
filter: [{ field: 'query', oneOf: ['chr1', 'chr2'] }]
```

```js
filter: [{ field: 'score', range: [100, 500] }]
```

```js
filter: [{ field: 'gene_group', valid: true }]
```

```js
filter: ['jexl:feature.end - feature.start > 1000']
```

## Related links

- **Used by:** [LGVSyntenyDisplay](../lgvsyntenydisplay), as `coverage.alleles.filter`, `coverage.interbase.filter`, `filter`
- **Used by:** [LinearAlignmentsDisplay](../linearalignmentsdisplay), as `coverage.alleles.filter`, `coverage.interbase.filter`, `filter`, `pileup.bases.filter`
- **Used by:** [LinearBasicDisplay](../linearbasicdisplay), as `filter`
- **Used by:** [LinearHicDisplay](../linearhicdisplay), as `filter`
- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `coverage.alleles.filter`, `coverage.interbase.filter`
- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `filter`, `marks.filter`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `filter`, `marks.filter`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `filter`, `marks.filter`
- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `filter`
- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `ribbons.filter`
- **Extended by:** [RowPredicate](../rowpredicate)

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-field">**field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | the field tested, as the display names its fields, or a jexl: expression computed per feature |
| <span id="slot-equal">**equal**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | the value must equal this |
| <span id="slot-lt">**lt**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value must be below this |
| <span id="slot-lte">**lte**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value must be at most this |
| <span id="slot-gt">**gt**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value must be above this |
| <span id="slot-gte">**gte**</span><br>[`maybeNumber`](/docs/config_guides/slot_types#the-maybe-types) | the value must be at least this |
| <span id="slot-oneof">**oneOf**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | the value must be one of these |
| <span id="slot-noneof">**noneOf**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | the value must be none of these; a record with no value passes |
| <span id="slot-range">**range**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | Vega-Lite's [min, max], both ends included and a null end open; it loads as gte and lte, the tighter bound winning where either is also written |
| <span id="slot-valid">**valid**</span><br>[`maybeBoolean`](/docs/config_guides/slot_types#the-maybe-types) | true admits only records with a value for the field, false only those without |
