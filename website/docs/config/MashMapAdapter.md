---
id: mashmapadapter
title: MashMapAdapter
description: "Reads MashMap .out alignment files, which need the query and target assembly names."
sidebar_label: Adapter -> MashMapAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/MashMapAdapter/configSchema.ts).

Reads MashMap `.out` alignment files, which need the query and target
assembly names.

## Example usage

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['hg19', 'hg38'],
  adapter: {
    type: 'MashMapAdapter',
    uri: 'https://example.com/aln.out',
    queryAssembly: 'hg19',
    targetAssembly: 'hg38',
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

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "MashMapAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-outlocation">**outLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/mashmap.out', locationType: 'UriLocation' }</code> | location of the MashMap `.out` file — PAF-like records with MashMap's approximate identity in place of a CIGAR, so the bands it draws are mapping blocks with no base-level alignment inside them. |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; a file whose sequence names carry PanSN prefixes lists any number, in any order |
| <span id="slot-targetassembly">**targetAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the target assembly name |
| <span id="slot-queryassembly">**queryAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the query assembly name |
| <span id="slot-assemblynametopansn">**assemblyNameToPanSN**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix. |
