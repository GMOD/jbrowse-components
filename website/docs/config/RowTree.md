---
id: rowtree
title: RowTree
description: "rows.tree, the dendrogram beside the rows: its newick, and where a clustering run computed it, the locus and settings it ran with. A string is the newick."
sidebar_label: Display setting -> RowTree
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/rowTreeConfigSchema.ts).

`rows.tree`, the dendrogram beside the rows: its newick, and where a
clustering run computed it, the locus and settings it ran with. A string is
the newick. The provenance is keyed by the newick, as `rows.sort` is by
`rows.field`: a write of another newick, as a member or whole, emptying it
or filling it included, drops any provenance entry for a tree it no longer matches, so provenance
always describes the tree stored with it. A plot read gives the object whichever form was written.
Whether it draws is `rows.axis.tree`.

## Example usage

```js
{ type: 'LinearVariantDisplay', rows: { tree: '((HG002,HG003),HG004);' } }
```

## Related links

- **Used by:** [LinearMafDisplay](../linearmafdisplay), as `rows.tree`
- **Used by:** [LinearManhattanDisplay](../linearmanhattandisplay), as `rows.tree`
- **Used by:** [LinearMarkDisplay](../linearmarkdisplay), as `rows.tree`
- **Used by:** [LinearMultiRowFeatureDisplay](../linearmultirowfeaturedisplay), as `rows.tree`
- **Used by:** [LinearVariantDisplay](../linearvariantdisplay), as `rows.tree`
- **Used by:** [LinearWiggleDisplay](../linearwiggledisplay), as `rows.tree`
- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `rows.tree`
- **Used by:** [Rows](../rows), as `tree`
- **Used by:** [RowsWithStep](../rowswithstep), as `tree`
- **Used by:** [WiggleRows](../wigglerows), as `tree`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Changing `newick`, emptying or filling it included, clears `provenance`, which names the old values, unless the same write sets it. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-newick">**newick**</span><br>[`maybeString`](/docs/config_guides/slot_types#the-maybe-types) | The tree as newick, its leaves the row names. Writing `rows.tree: "(a,b);"` sets this slot. |
| <span id="slot-provenance">**provenance**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | The locus and settings a clustering run computed the tree from; unset for a tree that arrived as data, which rotates towards `rows.sort`. A write of another `newick` drops it unless it states one. |
