---
title: Default session
description:
  Setting the initial session state loaded for all users, and shipping named
  sessions users can switch between
guide_category: Appearance
---

A `defaultSession` in `config.json` sets what every visitor sees first. Give
each view an assembly, a location and the tracks to open. This one opens on a
region of `ctgA` with the `volvox_genes` track from the config's `tracks` list:

```json session
{
  "defaultSession": {
    "name": "Session",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "volvox",
        "loc": "ctgA:1-50000",
        "tracks": ["volvox_genes"]
      }
    ]
  }
}
```

- [](/docs/automating) lists every field a view takes (`grow`, `highlight`,
  `tracklist`, `nav`, `regions` for a whole-genome view of chosen chromosomes)
  and the view settings that go on the same object.
- **A track entry can be an object** when it needs a display option:
  `{ "trackId": "volvox_genes", "height": 200 }` opens the track at that height,
  and any slot the display defines works there.
- **A link with its own location or session ignores the `defaultSession`**:
  `&loc=` and `&session=` build a fresh one. With
  [`&extendSession=true`](/docs/urlparams#navigating-within-the-default-session)
  the link navigates within it, keeping its tracks and settings.

## Arranging several views

Views stack down the page. A `layout` beside them arranges them into panels, by
their positions in `views`, in the same shape a session spec takes
([](/docs/urlparams#tiled-views--workspaces)):

```json session
{
  "defaultSession": {
    "name": "Two loci",
    "views": [
      { "type": "LinearGenomeView", "assembly": "volvox", "loc": "ctgA" },
      { "type": "LinearGenomeView", "assembly": "volvox", "loc": "ctgB" }
    ],
    "layout": {
      "direction": "horizontal",
      "children": [
        { "views": [0], "size": 70 },
        { "views": [1], "size": 30 }
      ]
    }
  }
}
```

## Referencing tracks by trackId

A view's `tracks` names `trackId`s from the top-level `tracks` list. The session
never repeats an adapter.

A track missing from that list (or from the assembly) shows an error in the
browser while the rest of the session opens, and `jbrowse validate` reports it.
A pipeline that regenerates `config.json` therefore has to
[keep trackIds stable](/docs/config_guides/deploying#keep-trackids-stable-for-reproducible-links).

## Install a session with the CLI

`jbrowse set-default-session` copies a session file into a config. Save the
object above, without the `defaultSession` wrapper, as `session.json`:

```bash
# prints the trackIds a config defines, for the session's `tracks`
jq '.tracks[].trackId' myproject/config.json
jbrowse set-default-session --session session.json --out myproject
```

## Sessions the app exports

**File → Export session** writes a full state snapshot, for a view built by
clicking. `jbrowse set-default-session` takes the file as it is. By hand, use
the object under its `session` key as the `defaultSession`.

For anything you keep editing, read the locus and track ids off it into a
hand-written view:

- Each track in it has a `configuration` reference and a `displays` array.
- A config slot added to one of those displays (`"height": 250`) is dropped
  without warning. The same key works in a track entry like the one above
  ([what a view takes](/docs/automating#what-a-view-takes)).

## Shipping several named sessions

[`preConfiguredSessions`](/docs/config/jbrowserootconfig/#slot-preconfiguredsessions)
is a top-level list of the same session objects, each with a `name`. Visitors
switch between them under **File → Pre-configured sessions** in JBrowse Web and
JBrowse Desktop, so one instance can have a session for each figure of a paper:

```json
{
  "defaultSession": { "name": "Overview", "views": [] },
  "preConfiguredSessions": [
    { "name": "LCT haplotype", "views": [] },
    { "name": "MHC region", "views": [] }
  ]
}
```

A `preConfiguredSessions` entry naming a track outside the top-level `tracks`
array opens without it, the same rule as `defaultSession`.

## See also

- [Intro to the config.json format](/docs/config_guides/intro)
- [URL parameters](/docs/urlparams)
- [](/docs/config_guides/deploying)
