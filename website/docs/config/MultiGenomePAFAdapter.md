---
id: multigenomepafadapter
title: MultiGenomePAFAdapter
description: "Loads a single PAF holding alignments among several genomes, where every sequence name is PanSN-prefixed with its assembly (sample#haplotype#contig)."
sidebar_label: Adapter -> MultiGenomePAFAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/MultiGenomePAFAdapter/configSchema.ts).

Loads a single PAF holding alignments among several genomes, where every
sequence name is PanSN-prefixed with its assembly (`sample#haplotype#contig`).
The file may state any set of pairs: a complete all-vs-all (`minimap2 all.fa
all.fa`, or the PGGB mapping step), or a star of many haplotypes against one
reference (as HPRC publishes against GRCh38). One file (and one track) then
backs every synteny band of a multi-way view: the synteny view tells the
adapter which pair a given band draws, and the adapter keeps only those
records, stripping the PanSN prefix to recover each assembly's own refName. A
band between two assemblies the file never aligns shows a message instead of
drawing empty. In a plain LGV (LGVSyntenyDisplay) there is no band to isolate, so the
track draws its assembly against every other sample in the file — "one vs
all" — including samples not listed in `assemblyNames`, and labels those
mates by their PanSN prefix. `assemblyNames` therefore only needs to list
the assemblies you actually load into JBrowse and want the track to appear
on.

## Example usage

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['grape', 'peach', 'cacao'],
  adapter: {
    type: 'MultiGenomePAFAdapter',
    uri: 'all_vs_all.paf.gz',
    assemblyNames: ['grape', 'peach', 'cacao'],
  },
}
```

## Related links

- **Track:** [SyntenyTrack](../syntenytrack)
- **Display:** [ChordSyntenyDisplay](../chordsyntenydisplay)
- **Display:** [DotplotDisplay](../dotplotdisplay)
- **Display:** [LGVSyntenyDisplay](../lgvsyntenydisplay)
- **Display:** [LinearMarkDisplay](../linearmarkdisplay)
- **Display:** [LinearSyntenyDisplay](../linearsyntenydisplay)
- **Display:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay)

## Config slots

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "MultiGenomePAFAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-paflocation">**pafLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/file.paf', locationType: 'UriLocation' }</code> | can be optionally gzipped |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; a file whose sequence names carry PanSN prefixes lists any number, in any order |
| <span id="slot-targetassembly">**targetAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the target assembly name |
| <span id="slot-queryassembly">**queryAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the query assembly name |
| <span id="slot-assemblynametopansn">**assemblyNameToPanSN**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix. |
| <span id="slot-attributecolumns">**attributeColumns**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | PAF tags to offer as color-by fields, by name: ["syri", "color"] offers `syri:Z:INV` as a field whose labels paint in the `color:Z:` beside them |
