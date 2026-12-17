---
title: Display settings
description:
  Change a track's height, color and read pairing, then make the change stick in
  a link, a session file, or config.json
guide_category: Tutorials
tutorial_category: Configuration & embedding
---

A change made from a track's menu lasts as long as the session that holds it. To
make the same change for everyone who opens a track, you need the setting's
name, and a setting in a track menu has a name you can type into a config. On
one CRAM track we:

- change three settings from the track menu and read their names back out of the
  session JSON in the **Share** dialog
- write those names into the track's `displayDefaults` in `config.json`
- check which wins when a session and the track config set the same setting, and
  where a link, a session file and `config.json` each keep it
- pass the same settings to an embedded component through its `view` prop

## Prerequisites

- [JBrowse Web](/docs/quickstart_web) or
  [JBrowse Desktop](/docs/quickstart_desktop). The steps follow JBrowse Web, and
  a collapsed **In JBrowse Desktop** note covers each step that differs.

## Open the volvox structural-variant CRAM track

`volvox-sv (cram)` is the structural-variant CRAM in volvox, the small demo
dataset the JBrowse test builds ship. Open
[volvox at ctgA:1-10,000](https://jbrowse.org/code/jb2/main/?config=test_data/volvox/config.json&assembly=volvox&loc=ctgA:1-10000&tracks=volvox_sv_cram).
The track opens as a pileup of short reads at the default height, in the default
gray.

<details>
<summary>In JBrowse Desktop</summary>

Choose **File → Session → Open JBrowse Web link...** and paste the link above,
or **File → Session → Open config.json or .jbrowse file...** and give it
`https://jbrowse.org/code/jb2/main/test_data/volvox/config.json`. Desktop leaves
a config you open unchanged and saves your edits to a separate session file.

</details>

## Change height, color and read pairing from the track menu

Open the track's menu from the track label, then change three settings:

- Choose **Color by → Insert size and orientation**, which leaves
  normally-paired reads gray and colors the rest by how they disagree with the
  reference.
- Choose **Read connections → View as pairs/link supplementary alignments**,
  which puts each read on the same row as its mate.
- Drag the bottom edge of the track down to about 250px, so the deeper stack of
  paired rows fits.

**Advanced → Edit plot...** is a second route to the `encoding.color` and
`unit`: it shows them as text and applies edits live.

<Figure caption="The volvox-sv (cram) track 250 px tall, each read on a row with its mate and colored by insert size and orientation: gray pairs are normal, red ones sit too far apart, and teal, green and purple ones face the wrong way for a normal pair." src="/img/display_settings_url_snapshot.png" />

## Read the setting names back out of the session JSON

Click **Share**, then the gear icon in the share dialog, then **View session
JSON**.

<Video src="/media/config/settings_to_json.mp4" caption="Two settings chosen from the volvox-sv (cram) track menu, then the share dialog's View session JSON to display the session." />

JBrowse Web saves an edit to a configured track as the settings that changed, so
the session JSON lists the three settings under `trackConfigDeltas`, keyed by
the id of the track you edited:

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

<details>
<summary>In JBrowse Desktop</summary>

Choose **File → Session → Save session as...**, save a `volvox.jbrowse` file,
and open it in a text editor. A `.jbrowse` file is a whole config with the
session under `defaultSession`, and Desktop writes a track edit into it, so the
three keys appear in the `volvox_sv_cram` entry of its `tracks` array. Desktop
autosaves the open session to the file about a second after each edit, and
reopening the file restores every setting.

</details>

`height`, `unit` and `encoding.color` are the setting names in both apps. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, `encoding.color`
is a color scale, a field mapped to colors, and `unit` is the observation unit,
a read or a chain. The [config schema docs](/docs/config_guide) list the names
and values each display takes (e.g. [](/docs/config/linearalignmentsdisplay),
[](/docs/config/linearwiggledisplay)).

To find the key for any setting on any track, change it in the menu, share, and
read the new key from the JSON.

## Put the three settings in a track's displayDefaults

Settings saved in a session apply when that session opens. The same keys in a
track's `displayDefaults` apply every time the track loads, and in a served
`config.json` they apply for every visitor:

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

To select a non-default display type, write a `displays` array;
[configuring tracks](/docs/config_guides/tracks) covers both forms.

## Check which wins, session or config

When a session and `config.json` set the same key, the session wins, one key at
a time. The CRAM track in the shipped volvox config has no `displayDefaults` to
show that against, so this step uses a different track, the volvox gene track
`gff3tabix_genes_shorthand_jexl`, whose `displayDefaults` set `encoding.color`,
a jexl expression that returns blue for plus-strand features and red for
minus-strand ones, and `labels`, which names each feature with its type in
brackets. This session sets `encoding.color` on that track and nothing else:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-25000",
      "type": "LinearGenomeView",
      "tracks": [
        {
          "trackId": "gff3tabix_genes_shorthand_jexl",
          "encoding": { "color": { "value": "#8c8c8c" } }
        }
      ]
    }
  ]
}
```

The session's `encoding.color` replaces the config's, so the features are drawn
grey, and their labels still read `seg04 [match]` from
`displayDefaults`.[^snapshot]

| Route                              | Kept in             | Applies to              |
| ---------------------------------- | ------------------- | ----------------------- |
| **Share** link (`?session=`)       | the URL             | whoever opens that link |
| **Save session as...** (Desktop)   | the `.jbrowse` file | whoever opens that file |
| `displayDefaults` in `config.json` | the config file     | everyone, every session |

<details>
<summary>In JBrowse Desktop</summary>

Desktop has no address bar to paste a `?session=` URL into. **File → Session →
Export session to web...** uploads the session and gives you a JBrowse Web link
with the settings encoded in it.

</details>

## Pass display settings to an embedded component

The embedded React components take the same three keys through the `view` prop,
written beside the `trackId` in the view's `tracks` list:

```js
view: {
  loc: 'ctgA:1-10000',
  tracks: [
    {
      trackId: 'volvox_sv_cram',
      type: 'LinearAlignmentsDisplay',
      height: 250,
      unit: 'chain',
      encoding: { color: 'insertSizeAndOrientation' },
    },
  ],
}
```

See [embedding the linear genome view](/docs/tutorials/embed_linear_genome_view)
for the surrounding setup.

## See also

- [](/docs/config_guides/tracks)
- [](/docs/urlparams)
- [](/docs/tutorials/cli_desktop)
- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/config_guide)

[^snapshot]:
    Each entry in a view's `tracks` array is a plain `trackId` string or an
    object with `trackId` and settings written beside it. The inline settings
    are shorthand for a `displaySnapshot` key
    (`{ "trackId": "...", "displaySnapshot": { "height": 100 } }`); write the
    explicit form when you also need `trackSnapshot` for track-config fields.
