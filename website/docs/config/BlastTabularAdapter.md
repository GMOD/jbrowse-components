---
id: blasttabularadapter
title: BlastTabularAdapter
description: "Reads BLAST tabular output (-outfmt 6 or 7) as pairwise alignments between a query and a target assembly."
sidebar_label: Adapter -> BlastTabularAdapter
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `comparative-adapters` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/comparative-adapters/src/BlastTabularAdapter/configSchema.ts).

Reads BLAST tabular output (`-outfmt 6` or `7`) as pairwise alignments
between a query and a target assembly.

## Example usage

The default `columns` are BLAST's own `-outfmt 6` order, so a file produced
without custom columns needs only the two assemblies naming which side is
which:

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['grape', 'peach'],
  adapter: {
    type: 'BlastTabularAdapter',
    uri: 'https://example.com/hits.tsv',
    assemblyNames: ['grape', 'peach'],
    queryAssembly: 'grape',
    targetAssembly: 'peach',
  },
}
```

### Example: custom outfmt

If you passed your own column list to `-outfmt`, repeat it here exactly.
`qseqid sseqid qstart qend sstart send` must be among them; the rest are read
where present:

```js
{
  type: 'SyntenyTrack',
  trackId: 'my_track',
  name: 'My track',
  assemblyNames: ['grape', 'peach'],
  adapter: {
    type: 'BlastTabularAdapter',
    uri: 'https://example.com/hits.tsv',
    assemblyNames: ['grape', 'peach'],
    columns: 'qseqid sseqid qstart qend sstart send evalue',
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

Adapter slots go inside the track's `adapter`: `"adapter": { "type": "BlastTabularAdapter", ... }`. It also accepts the [shorthand](/docs/config_guides/file_types#the-uri-shorthand) keys `uri`, `baseUri` in place of writing a location slot out. Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types). Slots a base configuration contributes are listed here too, so this table is the whole surface.

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-blasttablelocation">**blastTableLocation**</span><br>[`fileLocation`](/docs/config_guides/slot_types#filelocation) = <code>{ uri: '/path/to/blastTable.tsv', locationType: 'UriLocation' }</code> | location of the BLAST tabular output (`-outfmt 6` or `7`). Set `columns` to match if the run used a custom column list. |
| <span id="slot-columns">**columns**</span><br>[`string`](/docs/config_guides/slot_types#string) = <span class="cell-more"><button type="button" class="cell-more-trigger"><code>'qseqid sseqid pident length mismatch gapopen qstart qend…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>'qseqid sseqid pident length mismatch gapopen qstart qend sstart send evalue bitscore'</code></pre></dialog></span> | Optional space-separated column name list. If custom columns were used in outfmt, enter them here exactly as specified in the command. At least qseqid, sseqid, qstart, qend, sstart, and send are required |
| <span id="slot-assemblynames">**assemblyNames**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | Array of assembly names to use for this file. For a two-genome file the query assembly name is the first value in the array, target assembly name is the second; a file whose sequence names carry PanSN prefixes lists any number, in any order |
| <span id="slot-targetassembly">**targetAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the target assembly name |
| <span id="slot-queryassembly">**queryAssembly**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | Alternative to assemblyNames: the query assembly name |
| <span id="slot-assemblynametopansn">**assemblyNameToPanSN**</span><br>[`frozen`](/docs/config_guides/slot_types#frozen) = <code>{}</code> | Maps an assembly name to its PanSN prefix in the file, when they differ: assembly `grape` stored as `Vitis_vinifera#1#chr1` needs `{ grape: "Vitis_vinifera" }`. A prefix may name a sample or one haplotype (`{ grape_hap1: "grape#1" }`). Unmapped assemblies are their own prefix. |
