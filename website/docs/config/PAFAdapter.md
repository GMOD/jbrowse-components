---
id: pafadapter
title: PAFAdapter
description: "Reads PAF pairwise alignment files, as written by minimap2 or wfmash, into memory."
sidebar_label: Adapter -> PAFAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/PAFAdapter/configSchema.ts).

Reads PAF pairwise alignment files, as written by minimap2 or wfmash, into
memory.

A file whose sequence names carry each assembly's PanSN prefix
(`sample#haplotype#contig`) can be read by name, and is when the config lists
three or more assemblies, sets `assemblyNameToPanSN`, or lists none. It may
then align any number of genomes, a complete all-vs-all (`minimap2 all.fa
all.fa`, or the PGGB mapping step) or a star of many haplotypes against one
reference, and one track backs every synteny band of a multi-way view. The
view tells the adapter which pair a band draws, and the adapter strips the
PanSN prefix to recover each assembly's own refName. In a plain LGV the
track draws its assembly against every other sample in the file, so
`assemblyNames` need only list the assemblies you load. Otherwise the file is
a two-genome alignment read as `[query, target]`.

## Example usage

A PAF has no index, but it needs the query and target assembly names (query
first):

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg19', 'hg38'],
  adapter: {
    type: 'PAFAdapter',
    uri: 'https://example.com/aln.paf',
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
    type: 'PAFAdapter',
    uri: 'all_vs_all.paf.gz',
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

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "PAFAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-paflocation">**pafLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/file.paf', locationType: 'UriLocation' }</code> | location of the PAF file (minimap2, wfmash, and similar). May be gzipped. There is no index, so the whole alignment is read into memory — convert anything large with `jbrowse make-pif` and use the `PIFAdapter` instead. |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; three or more, read by their PanSN prefixes, go in any order |
| <span id="slot-targetassembly">**targetAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the target assembly name |
| <span id="slot-queryassembly">**queryAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the query assembly name |
| <span id="slot-assemblynametopansn">**assemblyNameToPanSN**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix. |
| <span id="slot-attributecolumns">**attributeColumns**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | PAF tags to offer as color-by fields, by name: ["syri", "color"] offers `syri:Z:INV` as a field whose labels paint in the `color:Z:` beside them |
