---
id: mcscanblocksadapter
title: MCScanBlocksAdapter
description: "Loads a multi-genome MCScan (jcvi) .blocks file: a reference-anchored, tab-delimited table where column 0 is a reference gene and each further column is that gene's ortholog in another genome (. = no…"
sidebar_label: Adapter -> MCScanBlocksAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/MCScanBlocksAdapter/configSchema.ts).

Loads a multi-genome MCScan (jcvi) `.blocks` file: a reference-anchored,
tab-delimited table where column 0 is a reference gene and each further
column is that gene's ortholog in another genome (`.` = no ortholog),
produced by `jcvi.compara.synteny mcscan` + `jcvi.formats.base join`.

A `.blocks` file describes N genomes at once, so one track backs every band of
a multi-way view: the synteny view tells the adapter which pair each band
draws, deriving that pair's gene links from the two matching columns. When
neither column is the reference the link is transitive (both orthologous to
the same reference gene) rather than a direct alignment. Every genome
`blockAssemblies` names is available that way unless `assemblyNames` narrows
it, and listing just two assemblies there pins the track to that pair.

Somewhere that names no pair, such as the track shown in a plain linear
genome view or the "Linear synteny view" launcher asking what a
locus aligns to, gets every pair the track declares at once, one set of links
per other genome. Group the display by mate assembly to read them as a lane
apiece.

A gene pair the table names on several rows draws once. Both ordinary table
shapes repeat one: a reference-anchored table names a transitive pair again
through each reference gene anchoring it, and an orthogroup table expanded a
copy at a time names every pair not touching that duplication once per row.

See the [ortholog tables tutorial](/docs/tutorials/multiway_synteny_grape_peach_cacao), which
covers building the table from jcvi, OrthoFinder, reciprocal best hits or
MCScanX, and stacking the genomes in one view.

## Example usage

`uri` is the shorthand for the anchor `.blocks` file, and each BED is its
path:

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['grape', 'peach', 'cacao'],
  adapter: {
    type: 'MCScanBlocksAdapter',
    uri: 'grape.blocks',
    blockAssemblies: ['grape', 'peach', 'cacao'],
    bedLocations: ['grape.bed', 'peach.bed', 'cacao.bed'],
  },
}
```

A table whose columns are in the track's `assemblyNames` order, as
`orthologs2jbrowse orthofinder` writes them in `--bed` order, can leave
`blockAssemblies` out:

```js
{
  type: 'SyntenyTrack',
  trackId: 'wheat_orthogroups',
  assemblyNames: ['tauschii', 'wheat', 'durum'],
  adapter: {
    type: 'MCScanBlocksAdapter',
    uri: 'tauschii.blocks.gz',
    bedLocations: ['tauschii.bed.gz', 'wheat.bed.gz', 'durum.bed.gz'],
  },
}
```

:::caution Gotcha

`blockAssemblies` and `bedLocations` are positional against the table's own columns, which is not necessarily the order `assemblyNames` lists or the order the genomes were given to whatever wrote the table. Get it wrong and every gene is looked up in another genome's BED; the track fails with the column order named, rather than drawing empty. The table has no coordinates, so the adapter places each gene by matching its id against column 4 of its column's BED, byte for byte. One column whose BED places none of its ids fails the track naming that column, since the rest still resolve and only the bands touching that genome would have been empty. BED column 1 has to match the assembly's reference sequence names, which is the one mismatch that still draws nothing rather than erroring.

:::

## Related links

- **Track:** [SyntenyTrack](../syntenytrack)
- **Display:** [ChordSyntenyDisplay](../chordsyntenydisplay)
- **Display:** [DotplotDisplay](../dotplotdisplay)
- **Display:** [LGVSyntenyDisplay](../lgvsyntenydisplay)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)
- **Display:** [LinearSyntenyDisplay](../linearsyntenydisplay)
- **Display:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "MCScanBlocksAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-mcscanblockslocation">**mcscanBlocksLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/mcscan.blocks', locationType: 'UriLocation' }</code> | location of the `.blocks` table: column 0 is a reference gene and each further column is that gene's ortholog in another genome, `.` where there is none. `blockAssemblies` names the columns and `bedLocations` resolves each column's gene names to coordinates. |
| <span id="slot-blockassemblies">**blockAssemblies**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | one assembly name per column of the blocks file, in column order (column 0 is the reference); unset, the track's `assemblyNames`. A genome may hold several columns, which is what `jcvi mcscan` writes above `--iter=1` (a column per chain of synteny blocks, so a duplicated region is a further column of the same genome) and what a self-comparison is; every column of a genome is drawn, so a gene with two copies in its mate draws a link to each |
| <span id="slot-bedlocations">**bedLocations**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>[]</code> | one BED per column of the blocks file, as a path or a fileLocation, parallel to blockAssemblies, resolving that column's gene ids to coordinates |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | the assemblies this track can render, to narrow it below what the table describes: two entries pin it to a single pair. Unset (the default) is every genome `blockAssemblies` names, so one track backs every band of a multi-way view and the view picks each band's pair. Every entry must appear in blockAssemblies. A genome spanning several columns is named once here, not once per column |
| <span id="slot-attributecolumns">**attributeColumns**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | names for the extra columns that follow the gene columns, in order, so an ortholog table can hold per-link measurements the format has no column for: `["identity", "dn", "ds", "goc_score"]` reads column N as `identity` where N is `blockAssemblies.length`. Each becomes a feature attribute, so it shows in the detail panel, and `dn`/`ds` are what the synteny view's `Color by value → dN/dS` reads. A cell of `.`, `NA`, `NULL` or empty is a missing value rather than a zero. A column of text, an ancestral linkage group or an orthogroup label say, is kept as text and `Color by value → <column>` paints one color per distinct label; a column named `color` holding CSS colors is what that mode paints a label with when the file has one.<br><br>These describe the row. On a two-genome table a row is one link, which is what makes a per-link measurement meaningful; on an N-genome table a row is an orthogroup spanning several pairs, so only a value that describes the whole group belongs there |
