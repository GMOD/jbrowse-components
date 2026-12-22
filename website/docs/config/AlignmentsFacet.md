---
id: alignmentsfacet
title: AlignmentsFacet
description: "The alignments displays' facet: SectionFacet's field, sort and hidden, and the sections drawn as their coverage alone."
sidebar_label: Display setting -> AlignmentsFacet
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `alignments` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/alignments/src/LinearAlignmentsDisplay/alignmentsFacetConfigSchema.ts).

The alignments displays' `facet`: SectionFacet's `field`, `sort` and
`hidden`, and the sections drawn as their coverage alone.

## Example usage

```js
{
  type: 'LinearAlignmentsDisplay',
  facet: { field: 'tags.HP', coverageOnly: ['2'] },
}
```

## Related links

- **Used by:** [LGVSyntenyDisplay](../lgvsyntenydisplay), as `facet`
- **Used by:** [LinearAlignmentsDisplay](../linearalignmentsdisplay), as `facet`
- **Base config:** [SectionFacet](../sectionfacet)

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Changing `field` clears `sort`, `hidden` and `coverageOnly`, which name the old values, unless the same write sets them. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-coverageonly">**coverageOnly**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The keys of the sections that draw their coverage and no reads, as the arrow on a section's chip writes them. A new `field` starts with none. |
| <span class="slot-group">Inherited from [SectionFacet](../sectionfacet)</span> | <span class="slot-group-count">1 slot</span> |
| <span id="slot-hidden">**hidden**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The keys of the sections hidden from the stack, as a section chip's Hide writes them; "Show all" clears it. |
| <span class="slot-group">Inherited from [Facet](../facet)</span> | <span class="slot-group-count">2 slots</span> |
| <span id="slot-field">**field**</span><br>[`featureField`](/docs/config_guides/slot_types#featurefield) = <code>''</code> | A feature field, or on a row display a row attribute, whose values each get a labelled section of the track: a field name, a dotted path into a structured field (`INFO.SVTYPE`, a read's `tags.HP`), a `jexl:` expression, or `strand`. A feature with no value stacks last, under `field: none` (`(no value)` for a `jexl:` field, whose sections show the value alone). The variant display's row attribute is a sample attribute, and the mark displays' is `group`, their `rows.groups`. The alignments displays also take a read dimension here, as their own `facet` slot lists. Writing `facet: "strand"` sets this slot. |
| <span id="slot-sort">**sort**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The values whose sections stack first, in order, as Vega-Lite's `sort` lists them: the rest follow sorted, and none is dropped. Empty stacks every section sorted, and a `strand` facet forward, reverse, then unstranded (`1`, `-1`, `0`). |
