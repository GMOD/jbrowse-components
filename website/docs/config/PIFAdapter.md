---
id: pifadapter
title: PIFAdapter
description: "Reads a tabix-indexed PAF (PIF) file, built by jbrowse make-pif, fetching only the alignments in view, for large synteny datasets."
sidebar_label: Adapter -> PIFAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/PIFAdapter/configSchema.ts).

Reads a tabix-indexed PAF (PIF) file, built by `jbrowse make-pif`, fetching
only the alignments in view, for large synteny datasets. The `uri`
shorthand auto-resolves the `.tbi` index (pass `csi: true` for a `.csi`
index).

A two-genome file lists its assemblies as `[query, target]`. A file whose
sequence names carry each assembly's PanSN prefix (`sample#haplotype#contig`)
is read by name instead, as `PAFAdapter` reads one, when the config lists
three or more assemblies, sets `assemblyNameToPanSN`, or lists none. It may
then align any number of genomes, a complete all-vs-all or a star against
one reference, `assemblyNames` lists them in any order, and the synteny view
tells the adapter which pair each band draws. When every row targets one
assembly, or every row queries from one, the header names it as the star's
anchor, and a multi-way display composes its lanes' links through it.

Registered in v4 as `PairwiseIndexedPAFAdapter`, which a config may still
say.

## Example usage

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg19', 'hg38'],
  adapter: {
    type: 'PIFAdapter',
    uri: 'https://example.com/aln.pif.gz',
    queryAssembly: 'hg19',
    targetAssembly: 'hg38',
  },
}
```

A PanSN-named file aligning several genomes:

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['grape', 'peach', 'cacao'],
  adapter: {
    type: 'PIFAdapter',
    uri: 'all_vs_all.pif.gz',
    assemblyNames: ['grape', 'peach', 'cacao'],
  },
}
```

:::caution Gotcha

`assemblyNames` is `[query, target]`, which is the **reverse** of the order minimap2 and nucmer take their inputs (`minimap2 target.fa query.fa`). Getting it backwards draws every alignment against the wrong assembly, and the adapter raises no error. Set the named `queryAssembly` and `targetAssembly` fields instead and the ordering can't be misread.

:::

:::caution Gotcha

Two assemblies with no `assemblyNameToPanSN` read by column, even from PanSN names, as a two-genome pggb file needs. To read a two-genome PanSN file by name, set `assemblyNameToPanSN`, e.g. `{ grape: 'grape', peach: 'peach' }`.

:::

:::caution Gotcha

A file read by name strips the PanSN prefix, so an assembly whose own refNames keep it (`HG002#1#chr1`) draws nothing. Give that assembly `refNameAliases` naming `chr1` as an alias of `HG002#1#chr1`.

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

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "PIFAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri`, `csi` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-pifgzlocation">**pifGzLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ uri: '/path/to/data/file.pif.gz', … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{&#10;&#160;&#160;&#160;&#160;uri: '/path/to/data/file.pif.gz',&#10;&#160;&#160;&#160;&#160;locationType: 'UriLocation'&#10;&#160;&#160;}</code></pre></dialog></span> | location of the tabix indexed PAF (pif) |
| <span id="slot-coarsebpperpxthreshold">**coarseBpPerPxThreshold**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>10000</code> | bpPerPx threshold at which a view on "Level of detail: automatic" switches from the per-row CIGAR tier (lowercase t/q prefix) to the coarse tier (uppercase T/Q prefix), whose CIGAR is folded to its large indels. The file has the last word: one with no coarse tier (make-pif --no-coarse) serves the fine tier at every zoom, and a threshold below the `--coarse` bound its `#pif` header states is raised to that bound, since below it the coarse tier is served at zooms where the indels it folded away are wide enough to see.<br>_advanced_ |
| <span id="slot-index">**index**</span><br>[TabixIndex](../tabixindex) | The tabix index location and its kind. The `uri` shorthand derives both, so a config using it states neither. |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; three or more, read by their PanSN prefixes, go in any order |
| <span id="slot-targetassembly">**targetAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the target assembly name |
| <span id="slot-queryassembly">**queryAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the query assembly name |
| <span id="slot-assemblynametopansn">**assemblyNameToPanSN**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix. |
| <span id="slot-attributecolumns">**attributeColumns**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | PAF tags to offer as color-by fields, by name: ["syri", "color"] offers `syri:Z:INV` as a field whose labels paint in the `color:Z:` beside them |
