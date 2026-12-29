---
id: lanerows
title: LaneRows
description: "The multi-way synteny display's rows: a lane per genome, or with field: 'refName' a lane per copy of the anchor window a genome holds."
sidebar_label: Display setting -> LaneRows
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneRowsConfigSchema.ts).

The multi-way synteny display's `rows`: a lane per genome, or with `field:
'refName'` a lane per copy of the anchor window a genome holds. It is the
arrangement a reader gives the lanes, by name, and writing it changes only
the members stated. `sort` lists the lanes that stack first, in order, and
`order` says how the rest follow: as the track lists them, or by structure,
each beside the lane most alike in the anchor's sequence or genes it holds. Among copy lanes the anchor's assembly named in `sort` stacks
the anchor at that place, where otherwise it stacks first. `kept` names the
lanes drawn, empty drawing every lane, or past eight lanes that do not fit
the height, those that fit it unscrolled with a notice counting the rest.
`tree` is a species tree the lanes stack down, drawn left of them. Lanes
take no groups: grouping lanes by phenotype was declined, so write that
order into `sort`. A string is the field.

## Example usage

```js
{
  type: 'MultiWaySyntenyDisplay',
  rows: {
    sort: ['GCF_000346465.2', 'poplar'],
    kept: ['GCF_000346465.2', 'poplar', 'citrus'],
    colors: { poplar: '#1b9e77' },
  },
}
```

```js
{
  type: 'MultiWaySyntenyDisplay',
  rows: { field: 'refName', sort: ['{grape}chr9', 'peach', '{grape}chr11'] },
}
```

```js
{
  type: 'MultiWaySyntenyDisplay',
  rows: { tree: '(((hg38,panTro6),rheMac10),(mm39,rn7));' },
}
```

```js
{ type: 'MultiWaySyntenyDisplay', rows: 'refName' }
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `rows`

## Config slots

A setting written to it names members one by one: a member left out stays as it is, and `null` resets one. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-field">**field**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('auto', 'assembly', 'refName', 'piece') = <code>'auto'</code> | What one lane is: `assembly`, a lane per genome drawing the contig that best explains the window, or `refName`, a lane per contig of a genome holding a copy of the window, a polyploid's homoeologs or an old duplication's ohnologs, each read against the anchor alone. A copy lane is named as a locstring names a contig with its assembly, `{grape}chr9`, and answers to its genome's name: a `labels` or `colors` entry naming the genome reaches each of its copies, a `kept` one keeps each copy unless `kept` names one of them, and a `sort` one places the copies no other entry names. With genome lanes a copy named in `kept` or `sort` stands for its genome, so switching keeps both. A contig holding under a tenth of its genome's heaviest contig's evidence draws no lane unless `kept` names it. The anchor's own contig draws no lane; its genome's other contigs draw as copies. `piece` draws a lane per stretch of a contig the window places, stretches a window apart drawn apart and one record's never, with no floor, so a haplotype in several pieces draws every one; a piece lane is named after its contig with the first base its piece places when it first draws, `{HG00097.1}CM094061.1[21912395]`, keeps that name while a pan or zoom moves its ends and, once a setting names it, over a reload, and answers to its genome's name as a copy lane does. A `kept` piece no lane holds stands for its contig's pieces. `auto` draws genome lanes where `spans` names a mate by its genome; else piece lanes where the source's header declares haplotype lanes, copy lanes where the track's `assemblyNames` name at most one genome besides the anchor, or, where they name the anchor alone, the lanes its source declares do, and genome lanes across more. |
| <span id="slot-sort">**sort**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The lanes that stack first, by name, in this order; the rest follow as `order` says. Among copy lanes, the anchor's assembly named here stacks the anchor at that place. |
| <span id="slot-tree">**tree**</span><br>[RowTree](../rowtree) | A tree of the track's genomes, a [RowTree](../rowtree), its leaves the lanes' assembly names or aliases. The lanes stack down its leaves, ahead of any lane it does not name, turned at its nodes to keep the anchor first and to follow `sort`. A `sort` that splits a clade places the lanes itself, and the tree hides until `sort` is reset. It draws beside the lanes that follow it, a genome with several copy lanes forking into them, and a click on a node writes that clade to `kept`. A copy lane of the anchor's own genome stacks below unless `sort` names it. It chooses no lanes: a leaf with no lane drawn is left out. |
| <span id="slot-axis">**axis**</span><br>[LaneRowAxis](../lanerowaxis) | Whether the tree draws, and its width. |
| <span id="slot-order">**order**</span><br>[`stringEnum`](/docs/config_guides/slot_types#stringenum) ('auto', 'listed', 'structure') = <code>'auto'</code> | How the lanes neither `tree` nor `sort` names follow the ones they do. `listed` stacks them in the order of the track's `assemblyNames`, then of the lanes the source declares. `structure` starts from the lane most like the anchor and stacks each lane beside the one most alike: in an alignment, by its deletions, insertions and inversions against the anchor, and in a gene table, by which of the anchor's genes it holds. It orders the lanes drawn by what the view shows, once per window, so a pan inside it, a zoom or a jump to part of it moves no lane, and lanes that differ too little to see keep the rows they have. **Order lanes by structure** in the Lanes menu orders them by the window in view. `auto` is `structure` for haplotypes read off a graph whose ribbons join neighbouring lanes and `listed` for any other source. A lane the first order leaves out follows by the other, then densest-first. Several copy lanes of one genome stack at its place, densest first in the window. |
| <span id="slot-labels">**labels**</span><br>[`stringMap`](/docs/config_guides/slot_types#stringmap) = <code>{}</code> | A label drawn for a lane in place of its name, by lane name. Where the lane labels draw is `labels.lanes`. |
| <span id="slot-colors">**colors**</span><br>[`stringMap`](/docs/config_guides/slot_types#stringmap) = <code>{}</code> | A color pinned on a lane, by lane name, the anchor's included, over the color its source declares for it: ggplot2's `scale_*_manual(values = c(name = ...))`. It draws as a bar beside the lane's label; a lane with neither draws none. A lane menu's Color... writes it. |
| <span id="slot-spans">**spans**</span><br>[`stringMap`](/docs/config_guides/slot_types#stringmap) = <code>{}</code> | The stretch of its contig a lane draws, by lane name, the anchor's included: a locstring, 1-based, `[rev]` drawing a mate lane reversed; a contig alias reads as its canonical name once the lane's assembly loads. A lane with a span starts where the anchor's span starts (at the displayed region's start where the anchor has none) and draws at the anchor's bp per px, so the rows scroll and zoom as one sheet and compare in length by eye. In a reversed view the whole sheet mirrors: the rows line up at the anchor span's start, on the right, and run leftward. It draws only its span, line, genes and ribbons alike, the line also cut to its contig, and it draws a row whether or not a record places it. Only the records say what matches what: the lane opens no hole, its header states its span and no change against the anchor, and votes, pins and freezing leave it where it is. The track's notices name a value that does not read, a `[rev]` on the anchor (the view sets its orientation), a lane name nothing answers to, a contig the lane's assembly lacks, a span past its contig's end, and an anchor span the view does not show. |
| <span id="slot-kept">**kept**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) of strings or numbers = <code>[]</code> | The lanes drawn, by lane name: it selects rather than narrows, replacing the track's lanes and able to add a lane the track does not configure. Empty draws the track's lanes, or every lane where it configures none; past eight lanes that do not fit the height at the floor pitch, it draws as many as fit unscrolled, more where more fit at twice that pitch, taken from `spans`, then `sort`, then the track's, then the lanes the source declares, and a notice under the stack counts the rest and opens the lane picker. |
