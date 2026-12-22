---
id: rowgroup
title: RowGroup
description: "One entry of a mark display's rows.groups: a row joins the group of the first entry whose match regex its name matches, facet: 'group' stacks the groups in bands, and rows.color: 'group' colors them."
sidebar_label: Display setting -> RowGroup
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `marks` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/marks/src/LinearMarkDisplay/rowGroupConfigSchema.ts).

One entry of a mark display's `rows.groups`: a row joins the `group` of the
first entry whose `match` regex its name matches, `facet: 'group'` stacks
the groups in bands, and `rows.color: 'group'` colors them.

## Example usage

```js
{
  type: 'LinearMultiRowFeatureDisplay',
  rows: {
    field: 'sample',
    groups: [
      { match: '^CLUP', group: 'Wolf' },
      { match: '^CLAT', group: 'Coyote' },
    ],
  },
}
```

## Related links

- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `rows.groups`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `rows.groups`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `rows.groups`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-match">**match**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | a regex a row name has to match; one that does not compile matches nothing |
| <span id="slot-group">**group**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | the group a matching row joins |
