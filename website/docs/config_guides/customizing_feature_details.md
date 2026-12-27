---
title: Customizing feature details
description:
  Customizing feature detail panels and the About track dialog with the
  formatDetails and formatAbout slots
guide_category: Callbacks
---

The track slot `formatDetails` changes what a click on a feature shows. Its
[jexl callbacks](/docs/config_guides/jexl) return an object of fields to add,
rewrite or hide. `formatAbout` does the same for the
[About track dialog](#the-about-track-dialog).

```json addtrack
{
  "trackId": "genes",
  "assemblyNames": ["volvox"],
  "name": "Genes",
  "uri": "volvox.sort.gff3.gz",
  "formatDetails": {
    "feature": "jexl:{name:'<a href=https://google.com/?q='+feature.name+'>'+feature.name+'</a>',extrafield:'Field added with custom callback:' + feature.name,phase:undefined,type:undefined}"
  }
}
```

<Figure src="/img/customized_feature_details.png" caption="A feature detail panel reshaped by the formatDetails callback above. The red callout marks the name field the callback rewrote into a link."/>

The `<a>` markup is needed only because the link text differs from the URL; a
value that is nothing but a URL is [linked for you](#bare-urls). The slots
(`feature`, `subfeatures`, `maxDepth`, `show`) are on the
[formatDetails config docs](/docs/config/formatdetails/).

## How the returned object is applied

The callback's object is shallow-merged onto the feature, and the result drives
the panel:

- **A new key** adds a row.
- **An existing key** replaces that row's value, core fields included:
  `{type: undefined}` removes the Type row, `{name: ...}` rewrites the Name row.
  `length` counts as one even though the panel computes it from `start`/`end`.
- **`undefined` or `null`** hides the row.
- **`subfeatures` can be hidden but not replaced.** Reshape each subfeature with
  the `subfeatures` callback instead; returning a new list is an error.
- **A non-object return is an error.** `"jexl:feature.name"` where
  `"jexl:{name:feature.name}"` was meant replaces the panel with a message
  naming the track, or the session configuration, whose callback failed.

- **The panel's rows and a plugin's extra panels** read the merged feature. An
  extra panel also gets the original as `unformatted`.
- **The sequence panel** reads only the original, so a rewritten name or type
  never reaches its FASTA header, transcript picker or sequence.
- **A saved session** keeps the raw feature and re-runs the callbacks on load,
  so editing a track's `formatDetails` reshapes an open panel in place.

### What a callback can see

- `feature` is the clicked feature, or in `subfeatures` the subfeature being
  formatted.
- `track` is the track's config, so one session-wide callback can link out per
  assembly:
  `"jexl:{ncbi:'https://www.ncbi.nlm.nih.gov/gene/?term='+feature.name+'+'+track.assemblyNames[0]}"`.
- In `subfeatures`, `parent` is the feature this one sits in and `depth` how far
  down, 1 for a gene's transcript and 2 for the transcript's exon, so a
  transcript row can hold its gene's name: `"jexl:{gene:parent.name}"`.

### Values are HTML, and bare URLs become links {#bare-urls}

- **Every value passes through an HTML sanitizer**, so `<b>`, `<a>` and
  `<table>` render as markup.
- **A value that is not recognizable HTML is escaped**: a VCF `<TRA>` allele
  still reads as `<TRA>`.
- **A value that is just a URL becomes a link** with no extra markup. The
  [cookbook's details recipe](/docs/cookbook#labels-tooltips-details) links a
  gene to NCBI that way.

### Static fields and maxDepth

- **A field that is the same on every feature** is a plain object, since only a
  string starting with `jexl:` is evaluated.
- **`maxDepth` bounds how far the panel goes.** A GFF3 gene nests three levels
  deep (gene, mRNA, then exon and CDS), so at `1` the panel shows the transcript
  cards but not the exon and CDS cards inside them.
- **The `subfeatures` callback runs on every level shown** and reads its level
  as `depth`, so `depth == 1 ? {...} : {}` reformats only the transcripts.

```json addtrack
{
  "trackId": "genes_transcripts_only",
  "name": "Genes",
  "uri": "volvox.sort.gff3.gz",
  "assemblyNames": ["volvox"],
  "formatDetails": {
    "feature": {
      "Source": "GENCODE v44",
      "Contact": "helpdesk@example.org",
      "phase": null
    },
    "subfeatures": "jexl:{Transcript:feature.name, phase:undefined}",
    "maxDepth": 1
  }
}
```

## Turn the panel off {#show}

`"show": false` keeps the panel from opening, on a click or from the right-click
menu. It is for a page that
[embeds JBrowse and shows the feature itself](/docs/embedded_components#feature-clicks).

## Session-wide `formatDetails`

The same slots exist under
[`configuration.formatDetails`](/docs/config/formatdetails/), applied to every
track:

```json
{
  "configuration": {
    "formatDetails": {
      "feature": "jexl:{Assembly:'hg19', score:undefined}",
      "subfeatures": "jexl:{Assembly:'hg19'}",
      "maxDepth": 2
    }
  }
}
```

Where a track sets the same slot, `feature` and `subfeatures` objects are
**merged** (the track's keys over the session's) and `maxDepth` **overrides**
(the track's value wins). `show` is off where either turns it off.

## Complex logic goes in a jexl function

Register a function from a small plugin, as the
[no-build plugin tutorial](/docs/developer_guides/no_build_plugin#adding-a-jexl-callback)
shows, and call it from the slot:
`"feature": "jexl:{name:formatName(feature)}"`. The function can return a whole
object (many attributes relabeled at once) or one value (a `dbxref` turned into
a link).

The feature a `formatDetails` callback receives is a plain object read from the
serialized session, so use property access (`feature.start`);
`feature.get('start')` fails here. See
[property access vs `get()`](/docs/config_guides/jexl#property-access-vs-get).

## The About track dialog

`formatAbout` reshapes the "About track" dialog the same way, on the track or
session-wide as [`configuration.formatAbout`](/docs/config/formatabout/). The
callback's variable is `config`, the track's own configuration:

```json addtrack
{
  "trackId": "genes",
  "name": "Genes",
  "uri": "volvox.sort.gff3.gz",
  "assemblyNames": ["volvox"],
  "formatAbout": {
    "uris": { "show": false },
    "config": "jexl:{Source:'GENCODE v44',adapter:undefined}"
  }
}
```

- [`uris.show`](/docs/config/formatabout/#slot-formatabouturisshow) set to
  `false` drops every file location from the dialog only; `config.json` still
  has them. A track cannot turn back on what a session-wide `false` hides.
- [`config`](/docs/config/formatabout/#slot-formataboutconfig) merges over the
  config shown, exactly as `formatDetails.feature` does.

## Adding a panel or replacing the widget

To add a section of your own or replace the widget wholesale, a plugin uses two
[extension points](/docs/developer_guides/extension_points/):

- `Core-extraFeaturePanel` appends a React component below the built-in sections
- `Core-replaceWidget` wraps or replaces the whole feature-details widget

## See also

- [](/docs/config_guides/jexl)
- [](/docs/config_guides/customizing_feature_colors)
- [](/docs/developer_guides/extension_points)
