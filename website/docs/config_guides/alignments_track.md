---
title: Alignments track
description: BAM/CRAM track config with BamAdapter and CramAdapter options
guide_category: Track types
---

Point an `AlignmentsTrack` at a BAM or CRAM with the `uri` shorthand and the
index resolves automatically. Coloring, height, and filtering are slots on the
`LinearAlignmentsDisplay`, set via `displayDefaults`.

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

<Figure src="/img/config_guides/alignments_insert_size_color.png" caption="One CRAM twice over the same window, with the slots unset above and `insertSizeAndOrientation` below. The lower track colors each mate by its orientation and insert size, and shows its legend."/>

- **The `uri` shorthand resolves the index** (`.bai` for a BAM, `.crai` for a
  CRAM); add `"csi": true` for a CSI-indexed BAM
  ([the `uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand))
- **CRAM decodes against the reference**, and both adapters take their
  `sequenceAdapter` from the enclosing assembly, so the track names none
  ([](/docs/config/bamadapter), [](/docs/config/cramadapter))
- **`encoding.color`, `height`, `filter`, the coverage band's `encoding.y` and
  the four bands, `coverage`, `pileup`, `junctions` and `readConnections`,** are
  [`LinearAlignmentsDisplay`](/docs/config/linearalignmentsdisplay) slots; each
  band object holds whether it draws and its height, and
  [`filter`](/docs/config/baselinearalignmentsdisplay/#slot-filter) is one list
  of field tests on the reads, the junctions and the connections. Reads draw
  gray with mismatches marked until
  [`encoding.color`](/docs/config/alignmentsencoding/#slot-color) names a field
  — `strand`, `insertSizeAndOrientation` or `tags.XX` — except under
  `unit: 'chain'`, which colors them by `insertSizeAndOrientation`, and
  [`pileup.bases`](/docs/config/pileupbases/) draws modifications or base
  quality over them; the [cookbook](/docs/cookbook#alignments-tracks) has the
  coloring, grouping and flag-filter recipe
- **[`unit`](/docs/config/linearalignmentsdisplay/#slot-unit) sets what one row
  is**, a read or a chain of a read with its mate and split segments;
  [`facet`](/docs/config/linearalignmentsdisplay/#slot-facet) stacks one
  labelled section per value of a read field (`pairOrientation`, `tags.HP`)

[Applying display settings](/docs/tutorials/display_settings) opens a track in a
given state from a link or an embedded view.

## See also

- [](/docs/user_guides/alignments_track)
- [](/docs/config_guides/grouping_and_ordering)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
