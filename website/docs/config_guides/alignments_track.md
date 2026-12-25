---
title: Alignments track
description: BAM/CRAM track config with BamAdapter and CramAdapter options
guide_category: Track types
---

Point an `AlignmentsTrack` at a BAM or CRAM, and set how the reads draw in
`displayDefaults`:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "my_alignments_track",
  "name": "My Alignments",
  "assemblyNames": ["hg19"],
  "adapter": { "type": "BamAdapter", "uri": "https://yourhost/file.bam" },
  "displayDefaults": {
    "encoding": { "color": "insertSizeAndOrientation" },
    "height": 250
  }
}
```

<Figure src="/img/config_guides/alignments_insert_size_color.png" caption="One CRAM twice over the same window, with the slots unset above and `insertSizeAndOrientation` below. The lower track colors each mate by its orientation and insert size, with the color key turned on."/>

- **The index** is found beside the file, `.bai` for a BAM and `.crai` for a
  CRAM. Add `"csi": true` for a CSI-indexed BAM
  ([the `uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand))
- **CRAM decodes against the reference**, which both adapters take from the
  track's assembly, so the track names none ([](/docs/config/bamadapter),
  [](/docs/config/cramadapter))

## Display settings

Each row is a member of `displayDefaults`, and a slot of
[`LinearAlignmentsDisplay`](/docs/config/linearalignmentsdisplay):

| To                                                   | Write                                                                               |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| color reads by strand, mapping quality or a tag      | `"encoding": { "color": "strand" }`, or `"mapq"`, `"tags.RG"`                       |
| draw methylation calls on the reads                  | `"pileup": { "bases": { "show": true, "encoding": { "color": "modifications" } } }` |
| put a read, its mate and its split pieces on one row | `"unit": "chain"`                                                                   |
| draw arcs between mates and split pieces             | `"readConnections": { "show": true }`                                               |
| keep reads of MAPQ 20 and up                         | `"filter": [{ "field": "mapq", "gte": 20 }]`                                        |
| draw the coverage alone                              | `"pileup": { "show": false }`                                                       |
| cap the coverage axis                                | `"coverage": { "encoding": { "y": { "scale": { "domainMax": 100 } } } }`            |
| hide the splice-junction arcs                        | `"junctions": { "show": false }`                                                    |
| show the color key                                   | `"legend": { "show": true }`                                                        |

- Reads draw gray with mismatches marked until
  [`encoding.color`](/docs/config/alignmentscolor/#preset-fields) names a field.
  Under `"unit": "chain"` they are colored by `insertSizeAndOrientation`
- [`pileup.bases`](/docs/config/pileupbases/) draws over the read color, and
  also takes `bisulfite`, `baseQuality` and `base`
- [`filter`](/docs/config/baselinearalignmentsdisplay/#slot-filter) tests reads,
  junctions and connections in one list. The coverage counts the reads that pass

### One section per haplotype

[`facet`](/docs/config/linearalignmentsdisplay/#slot-facet) stacks a labelled
section per value of a tag or a read field, each with its own coverage:

```json
"displayDefaults": {
  "facet": "tags.HP",
  "encoding": { "color": "tags.HP" }
}
```

<Figure caption="HG002 nanopore reads in a section per HP tag, colored by the same tag." src="/img/alignments/haplotype.png" />

[](/docs/config_guides/grouping_and_ordering#alignments-tracks) lists the read
fields and sets the order of the sections. The
[cookbook](/docs/cookbook#alignments-tracks) combines these settings in one
track, with flag filters.

To make a change from the track menu the default, see
[](/docs/config_guides/tracks#keep-a-change-made-in-the-track-menu).

## See also

- [](/docs/user_guides/alignments_track)
- [](/docs/config_guides/grouping_and_ordering)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
