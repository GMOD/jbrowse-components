---
title: Tracks
description: Configuration options common to all track types
guide_category: Core configuration
search_tags: trackid add track
---

A track is one data file drawn on a genome: an entry in the `tracks` list of a
[config.json](/docs/config_guides/intro), which says where the file is, which
assembly it belongs to, and how to draw it.

## The shortest track

A track needs a `trackId`, the file's `uri` and the `assemblyNames` it belongs
to:

```json addtrack loc=chr17:7,660,000-7,700,000
{
  "trackId": "hg38_genes",
  "name": "RefSeq genes",
  "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz",
  "assemblyNames": ["hg38"]
}
```

JBrowse fills in the rest, with the same guess the "Add track" dialog makes. A
key you write beside `uri` wins over the guess:

- **The track type, adapter and index file** come from the file's extension
  ([the extensions it knows](/docs/config_guides/file_types#the-whole-track-shorthand)).
- **`name`** defaults to the file name.
- **`assemblyNames`** can be left out of a config with exactly one assembly. A
  config with several needs it, and so does a track in a session's
  `sessionTracks`.

## The full form

The same track, spelled out. Write `type` and `adapter` when the extension does
not say enough:

```json addtrack loc=chr17:7,660,000-7,700,000
{
  "type": "FeatureTrack",
  "trackId": "hg38_genes",
  "name": "RefSeq genes",
  "assemblyNames": ["hg38"],
  "category": ["Annotation"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz"
  }
}
```

- `trackId` is the unique id every session and link names the track by. A
  renamed track lists its old ids in `aliases`.
- `category` nests the track in the
  [track selector](/docs/config_guides/track_selector).
- The adapter's `uri` is
  [a shorthand too](/docs/config_guides/file_types#the-uri-shorthand). The
  longhand here is `"gffGzLocation": { "uri": "..." }` and an `index`. A
  `{ "uri": "..." }` location needs `"locationType"` only where the type cannot
  be inferred, such as a local file path on desktop.

Every slot common to all track types is on the
[BaseTrack config docs](/docs/config/basetrack).

## Configuring displays

Appearance settings belong to a track's **displays**, the ways it can be drawn.
Put them in `displayDefaults`, and JBrowse hands each one to every display with
a slot of that name:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "variants_hg19",
  "name": "Variants",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://yourhost/file.vcf.gz"
  },
  "displayDefaults": {
    "encoding": { "color": { "value": "green" } },
    "height": 200
  }
}
```

- **A setting goes to each display that takes its value.** This color paints the
  linear, multi-sample and circular (chord) displays alike. `"color": "type"`
  would reach only the displays that can color by a field.
- **A value no display takes** fails the track's load, naming why. A misspelled
  key inside a value is ignored, with a warning on the console.
- **A name no display defines** is ignored, with a warning on the console.
- **A `type` narrows it to one display**: `"type": "LinearVariantDisplay"` sends
  every setting there alone. A display the track does not offer fails the load.

A `displays` list sets each display separately, for two displays with different
values for one setting, a display type other than the default, or a `displayId`
of your own (default `{trackId}-{displayType}`). An entry wins over
`displayDefaults` for any setting it names itself.

```json addtrack loc=chr17:7,660,000-7,700,000
{
  "type": "FeatureTrack",
  "trackId": "hg38_genes",
  "name": "RefSeq genes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz"
  },
  "displays": [
    {
      "type": "LinearBasicDisplay",
      "height": 200,
      "encoding": { "color": "strand" }
    }
  ]
}
```

The display types, grouped by the track type they attach to:

<!-- BEGIN GENERATED DISPLAY_TYPES -->

<!-- prettier-ignore -->
| Track type | Display types |
| --- | --- |
| [](/docs/config/alignmentstrack) | [](/docs/config/linearalignmentsdisplay)<br/>[](/docs/config/linearmarkdisplay) |
| [](/docs/config/featuretrack) | [](/docs/config/linearbasicdisplay)<br/>[](/docs/config/linearmanhattandisplay)<br/>[](/docs/config/linearmarkdisplay)<br/>[](/docs/config/linearmultirowfeaturedisplay)<br/>[](/docs/config/linearscoredisplay)<br/>[](/docs/config/linearwiggledisplay) |
| [](/docs/config/gccontenttrack) | [](/docs/config/linearwiggledisplay) |
| [](/docs/config/gwastrack) | [](/docs/config/linearmanhattandisplay) |
| [](/docs/config/hictrack) | [](/docs/config/linearhicdisplay) |
| [](/docs/config/ldtrack) | [](/docs/config/ldtrackdisplay) |
| [](/docs/config/maftrack) | [](/docs/config/linearmafdisplay)<br/>[](/docs/config/linearmarkdisplay) |
| [](/docs/config/multiquantitativetrack) | [](/docs/config/linearmarkdisplay)<br/>[](/docs/config/linearwiggledisplay) |
| [](/docs/config/quantitativetrack) | [](/docs/config/linearmarkdisplay)<br/>[](/docs/config/linearwiggledisplay) |
| [](/docs/config/referencesequencetrack) | [](/docs/config/linearreferencesequencedisplay) |
| [](/docs/config/syntenytrack) | [](/docs/config/chordsyntenydisplay)<br/>[](/docs/config/dotplotdisplay)<br/>[](/docs/config/lgvsyntenydisplay)<br/>[](/docs/config/linearmarkdisplay)<br/>[](/docs/config/linearsyntenydisplay)<br/>[](/docs/config/multiwaysyntenydisplay) |
| [](/docs/config/varianttrack) | [](/docs/config/chordvariantdisplay)<br/>[](/docs/config/linearmarkdisplay)<br/>[](/docs/config/linearvariantdisplay) |

<!-- END GENERATED DISPLAY_TYPES -->

## Turning a menu change into a config default {#keep-a-change-made-in-the-track-menu}

A change made from a track's menu lasts as long as the session. To make it the
default for everyone, read the setting's name off the session JSON and write it
in `displayDefaults`:

- Change the track until it looks right. Here, on
  [volvox's structural-variant CRAM](https://jbrowse.org/code/jb2/main/?config=test_data/volvox/config.json&assembly=volvox&loc=ctgA:1-10000&tracks=volvox_sv_cram),
  that is **Color by → Insert size and orientation**, **Read connections → View
  as pairs/link supplementary alignments**, and the track's bottom edge dragged
  down.
- Click **Share**, then the gear icon, then **View session JSON**. The changed
  settings are listed under `trackConfigDeltas`, by track. In JBrowse Desktop,
  choose **File → Session → Save session as...** and open the `.jbrowse` file in
  a text editor; the keys are in the track's entry.

<Video src="/media/config/settings_to_json.mp4" caption="Two settings chosen from a track menu, then the share dialog's View session JSON to read their names." />

```json
"trackConfigDeltas": {
  "volvox_sv_cram": {
    "displays": [
      {
        "displayId": "volvox_sv_cram-LinearAlignmentsDisplay",
        "height": 250,
        "unit": "chain",
        "encoding": { "color": { "field": "insertSizeAndOrientation" } }
      }
    ]
  }
}
```

Copy the keys into the track's `displayDefaults`:

```json addtrack
{
  "trackId": "volvox_sv_cram",
  "name": "volvox-sv (cram)",
  "uri": "volvox-sv.cram",
  "assemblyNames": ["volvox"],
  "displayDefaults": {
    "height": 250,
    "unit": "chain",
    "encoding": { "color": "insertSizeAndOrientation" }
  }
}
```

<Figure caption="The track with those defaults: 250 px tall, each read on a row with its mate, colored by insert size and orientation." src="/img/display_settings_url_snapshot.png" />

When a session and `config.json` set the same key, the session wins, one key at
a time, so a visitor can still change the track:

| Route                              | Kept in             | Applies to              |
| ---------------------------------- | ------------------- | ----------------------- |
| **Share** link (`?session=`)       | the URL             | whoever opens that link |
| **Save session as...** (Desktop)   | the `.jbrowse` file | whoever opens that file |
| `displayDefaults` in `config.json` | the config file     | everyone, every session |

[**Advanced → Edit plot...**](/docs/user_guides/edit_plot) in the track menu
shows the encoding settings as text. Edit them and press **Apply**.

## Copying a track's config out of the app

- **About track → Copy config** in the track menu copies the track's config JSON
  to the clipboard.
- **Settings → More settings → Edit as JSON...** shows the config as
  `config.json` writes it, to edit or copy. A non-admin's edits stay in their
  session, and **Reset track settings** clears them.
- **Copy track** adds a second track with the same config to the track selector,
  and **Copy and open track** also opens it in the current view.

## The "Zoom in to see more features" limits

A region over either of two limits shows "Zoom in to see features, or force load
this track for the rest of the session (may be slow)" with a **Force load**
button:

| Limit                                                   | Counts                                  | Under about 20 kb |
| ------------------------------------------------------- | --------------------------------------- | ----------------- |
| [`maxFeatureScreenDensity`](#raising-the-feature-limit) | features drawn per pixel of track width | does not apply    |
| [`fetchSizeLimit`](#raising-the-byte-limit)             | bytes the fetch would download          | is doubled        |

- **BigWig, Hi-C and reference sequence tracks have no limit**, since they read
  a summary at screen resolution.
- **Alignments and MAF tracks can show the message at any zoom**, since their
  bytes per base grow with the read depth or the number of species. Where
  zooming in to half the width leaves the byte estimate nearly unchanged, the
  message offers only **Force load**.

Where nobody can press the button (an embedded view, a notebook, a screenshot),
[`forceLoad`](/docs/config/baselineardisplay/#slot-forceload) on the display
loads the region regardless.

### Raising the feature limit

[`maxFeatureScreenDensity`](/docs/config/linearbasicdisplay/#slot-maxfeaturescreendensity)
is a number of features per pixel, so a wider window can draw more of them. Only
top-level features count: a gene, not its transcripts and exons.

- The default of 10 draws a whole bacterial genome, and most whole human
  chromosomes. (A whole chr10 or chr17 from a RefSeq GFF3 downloads about 2.8
  MB, and a limit of `1` would show the message there instead.)
- A variant track's limit is `records.maxFeatureScreenDensity`, 1 by default.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dense_genes",
  "name": "Genes",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "displayDefaults": { "maxFeatureScreenDensity": 50 }
}
```

### Raising the byte limit

[`fetchSizeLimit`](/docs/config/baselineardisplay/#slot-fetchsizelimit) is a
byte count. It goes in `displayDefaults`, or on a BAM, CRAM, BCF or VCF adapter,
where it applies to every display of the track that sets none:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "volvox_cram",
  "name": "volvox CRAM",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "CramAdapter",
    "uri": "volvox-sorted.cram",
    "fetchSizeLimit": 20000000
  }
}
```

A display set to its own default number counts as setting none, so on alignments
write a number other than 1 MB.

### Deep reads over a small genome

Amplicon sequencing of a virus puts thousands of reads over every base of a
genome a few tens of kilobases long. A BAM's `.bai` index has nothing finer than
a 16 kb bin, so where one bin's reads are over the limit, zooming in never
clears the message. Three changes help:

- Use CRAM, or index the BAM with `samtools index -c -m 10` and add
  `"csi": true` to the adapter. Both estimate a small window from what that
  window holds, so zooming in clears the message. A `.csi` built with the
  default `-m 14` estimates as a `.bai` does.
- Raise `fetchSizeLimit` on that track's adapter. The limit belongs to the one
  track, and an assembly this small has no larger window to ask for.
- Load a coverage bigWig from `mosdepth` or deepTools `bamCoverage` as a
  `QuantitativeTrack` for the whole-genome picture, and keep the reads for
  zoomed-in windows.

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "amplicon_reads",
  "name": "Amplicon reads",
  "assemblyNames": ["SARS-CoV-2"],
  "adapter": {
    "type": "CramAdapter",
    "uri": "amplicon.cram",
    "fetchSizeLimit": 60000000
  }
}
```

## See also

- [](/docs/config_guides/file_types)
- [](/docs/config_guides/track_selector)
- [](/docs/config_guides/deploying#generating-configjson-from-a-script)
- [](/docs/user_guides/edit_plot)
- [Config reference](/docs/config)
