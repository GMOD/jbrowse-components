---
title: Tracks
description: Configuration options common to all track types
guide_category: Core configuration
---

A track is a `trackId`, a `uri` and the `assemblyNames` it sits on; JBrowse
reads the track type and adapter off the file's extension. Write `type` and
`adapter` out when the extension does not say enough, and put appearance
settings (`encoding`, `height`, etc.) in a `displayDefaults` object, which
JBrowse routes to the right display.

A complete `config.json` with one assembly and one BigBed track, showing where a
track sits:

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [
    {
      "name": "hg19",
      "uri": "https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz"
    }
  ],
  "tracks": [
    {
      "type": "FeatureTrack",
      "trackId": "repeats_hg19",
      "name": "Repeats",
      "assemblyNames": ["hg19"],
      "category": ["Annotation"],
      "adapter": {
        "type": "BigBedAdapter",
        "uri": "https://jbrowse.org/genomes/hg19/repeats.bb"
      }
    }
  ]
}
```

- `trackId` is the unique id every session and link names the track by, and a
  renamed track lists its old ids in `aliases`; `assemblyNames` ties it to the
  assembly above; `category` nests it in the
  [track selector](/docs/config_guides/track_selector). Every slot common to all
  track types is on the [BaseTrack config docs](/docs/config/basetrack).
- The adapter uses the
  [`uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand) (longhand
  here: `"bigBedLocation": { "uri": "..." }`). A `{ "uri": "..." }` location
  needs `"locationType"` only where the type cannot be inferred, such as a local
  file path on desktop.

## The shortest track

The repeats track above, written short:

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [
    {
      "name": "hg19",
      "uri": "https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz"
    }
  ],
  "tracks": [
    {
      "trackId": "repeats_hg19",
      "uri": "https://jbrowse.org/genomes/hg19/repeats.bb"
    }
  ]
}
```

The type, adapter and index location come from the extension, the same guess the
"Add track" dialog makes, `name` defaults to the file name, and a config with
one assembly supplies `assemblyNames`. Any key written beside `uri` wins over
the guess
([the whole-track shorthand](/docs/config_guides/file_types#the-whole-track-shorthand)
lists the extensions). Two places imply no assembly: a session's
`sessionTracks`, where a track without `assemblyNames` has no assembly, and a
config with several assemblies. Name it there.

## Configuring displays

Appearance settings belong to a track's **displays**, the ways a track can be
drawn. A `displayDefaults` object routes each setting to every display whose
slot by that name takes the value:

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

- **A name reaches every display that takes the value.**
  `"color": { "value": "green" }` paints the linear, multi-sample and circular
  (chord) displays alike, and `height` sets all of them; `"color": "type"`
  reaches only the displays whose `encoding.color` paints by a field, and a
  value no display takes fails the track's load, naming why.
- **A name no display defines is ignored**, with a console warning so typos show
  up.
- **A `type` narrows it to one display**: `"type": "LinearVariantDisplay"` sends
  every setting there alone, and a display the track does not offer fails the
  load.

A `displays` array gives precise control: two displays with different values for
one setting, a non-default display type, or an explicit `displayId` (default
`{trackId}-{displayType}`). An entry wins over `displayDefaults` for any setting
it names itself.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "repeats_hg19",
  "name": "Repeats",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://jbrowse.org/genomes/hg19/repeats.bb"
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
default for everyone, find the setting's name and write it in `displayDefaults`.
Each setting in a track menu has a name, and the session JSON shows it:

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

- **Copy track** in the track menu copies the track's full config JSON; "Copy
  and open track" also opens the copy in the current view.
- **Settings** in the same menu, then **More settings → Edit as JSON...**, shows
  the track's config as `config.json` writes it. A non-admin's edits become a
  per-session override of the shared `config.json`, and "Reset track settings"
  clears it.

## The "Zoom in to see more features" limits

Two limits guard a region, and either one shows "Zoom in to see features, or
force load this track for the rest of the session (may be slow)" with a **Force
load** button: the bytes the fetch would download, and the features that would
be drawn on screen. The feature limit never holds back a region under about 20
kb, where the byte limit is doubled, and adapters that summarize at screen
resolution (bigWig, Hi-C, MultiWiggle, sequence) are never too large.

Alignments and MAF tracks' cost per reference base scales with read depth or
with the number of aligned species instead, which zooming does not reduce, so
the message can appear at any zoom. Once zooming in to half the width leaves the
byte estimate nearly unchanged, the message drops "Zoom in to see features" and
offers only **Force load**.

### Raising the feature limit

[`maxFeatureScreenDensity`](/docs/config/linearbasicdisplay/#slot-maxfeaturescreendensity)
is features per pixel of track width, so the budget grows with the window. Only
top-level features count (a gene, not its transcripts and exons), and the
default of 10 draws a whole bacterial genome. It also draws most whole human
chromosomes without asking: a whole chr10 or chr17 from a RefSeq GFF3 downloads
about 2.8 MB, and `"maxFeatureScreenDensity": 1` shows the banner there instead.
A variant track's budget is `records.maxFeatureScreenDensity`, 1 by default.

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

Where nobody can press the button (an embedded view, a notebook, a screenshot),
[`forceLoad`](/docs/config/baselineardisplay/#slot-forceload) on the display
loads the region regardless.

### Raising the byte limit

[`fetchSizeLimit`](/docs/config/baselineardisplay/#slot-fetchsizelimit) is a
byte count. The BAM, CRAM and VCF adapters have a `fetchSizeLimit` slot too,
which applies to every display of the track that sets no limit of its own, or
writes its own default (1 MB on alignments):

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "volvox_cram",
  "name": "volvox CRAM (small fetch size limit)",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "CramAdapter",
    "uri": "volvox-sorted.cram",
    "fetchSizeLimit": 1000
  }
}
```

### Deep reads over a small genome

Amplicon sequencing of a virus puts thousands of reads over every base of a
genome a few tens of kilobases long. A BAM's `.bai` index has nothing finer than
a 16 kb bin, so the estimate falls as the window narrows only until the window
fits inside one bin, and stops shrinking there. Where one bin's reads outweigh
the limit, as they can at thousands-fold depth, zooming in never clears the
message. Three changes help:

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
- [Config reference](/docs/config), every slot of every track, display and
  adapter type
