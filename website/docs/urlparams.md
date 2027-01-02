---
title: URL query parameter API
sidebar_label: URL parameters
description:
  Drive JBrowse Web from the URL with loc, assembly, tracks, and the session
  spec that launches any view type
---

JBrowse Web reads its launch state from the URL. Embedded components such as
`@jbrowse/react-linear-genome-view2` leave URL handling to the host app.

## Query string or hash fragment

- Every parameter works in either place: `?config=…&loc=…` or `#config=…&loc=…`.
- Use the fragment for a long value (an `encoded-` or `json-` session, a whole
  [session spec](#session-spec), a big `&sessionTracks=`). A browser never sends
  the fragment, where a server rejects a long query string with HTTP 414.
- The Share button writes every link as a hash URL, which also keeps a short
  link's key out of the web server's logs.
- If the fragment contains an `=`, JBrowse reads its parameters only from there
  and ignores the query string. A link must therefore put every parameter in the
  fragment: `?config=my.json#session=spec-{…}` loads the default `config.json`,
  not `my.json`.

## Linear genome view (simple)

One linear genome view, from a handful of parameters:

`http://host/jbrowse2/?config=test_data/config.json&loc=chr1:6000-7000&assembly=hg19&tracks=gene_track,vcf_track`

- `&assembly=`, `&loc=`, `&regions=`, `&nav=`, `&tracks=`, `&tracklist=`,
  `&highlight=`, `&sessionTracks=` and `&extendSession=` apply only to this
  launch. Every other launch type holds the same settings inside the session it
  loads.
- One of `&assembly=` or `&loc=` is what opens the view. Without either, the
  link opens the config's `defaultSession` and a notice names the parameters it
  left out.
- `?config=`, `&sessionName=`, `&renderer=`, `&tour=` and `&safeMode` work with
  any launch type.
- `&password=` holds an older [`&session=share-`](#sessionshare-) link's key.
- `&adminKey=` belongs to [](/docs/quickstart_adminserver), and `&adminServer=`
  is the address its edits are posted to, `/updateConfig` by default.
- Once the session is open, JBrowse replaces the parameters that asked for it
  with [`&session=local-`](#sessionlocal-) in the address bar, so copy the link
  you wrote rather than the one you see.

### ?config=

`?config=test_data/volvox/config.json`

- A path to a config file, relative to the current folder, fetched by the
  client. Omitted, JBrowse loads `config.json` from the current folder, which
  `@jbrowse/cli` sets up.
- `?config=none` skips the config entirely, for a `&hubURL=` whose hub supplies
  the assemblies and tracks.
- To change the default without putting `?config=` in every link, set
  `window.__jbrowseConfigPath` in the `<head>` of `index.html`
  ([](/docs/config_guides/deploying#serve-a-config-apart-from-the-app)). An
  explicit `?config=` still wins.

### &assembly=

`&assembly=hg19`, the `name` of an entry in the config's `assemblies` array.

### &loc=

`&loc=chr1:6000-7000`, navigated to on load. Accepted forms:

```text
&loc=chr1:6000-7000 // using - notation for range
&loc=chr1:6000..7000 // using .. notation for range
&loc=chr1:7000 // centered on this position
&loc=chr1 // the whole of one chromosome
&loc=chr1%206000%207000 // refName, start and end, whitespace separated
&loc=chr1:34M-35M // coordinates abbreviated with a unit suffix
&loc=GENEID // if you have used `jbrowse text-index`
&loc=GENE1%20GENE2 // several gene names, side by side
```

- A coordinate takes a `k`, `M` or `G` suffix, optionally followed by `b` or
  `bp`, and is expanded to whole base pairs on load. A unit written once after
  the end applies to both ends (`chr1:162.10-162.32Mb`).
- A location that starts past the end of its sequence is refused with an error
  naming where the sequence ends. An end that overshoots is cut to the sequence.
- A gene name needs a text index: one built with `jbrowse text-index`, or a hub
  track's own `searchIndex`
  ([track hubs](/docs/config_guides/text_searching#track-hubs)).
- Several whitespace-separated locstrings (`%20` in a URL) open a discontinuous
  view showing each region in turn, such as a gene and its fusion partner. The
  location box shows the same form, so what you copy out of it pastes into a
  URL.
- Several gene names, or names mixed with locstrings, open the same way; see
  [the search box](/docs/user_guides/basic_usage#using-the-location-search-box)
  for how a list resolves.
- `&loc=` and `&assembly=` start a fresh session, ignoring the config's
  `defaultSession`;
  [`&extendSession=true`](#navigating-within-the-default-session) navigates that
  session instead.

### &regions=

`&assembly=hg38&regions=chr1,chr2,chr3`

Restricts the whole-genome overview to these chromosomes, in this order, to drop
unplaced contigs or reorder.

- It requires `&assembly=`, and is ignored when `&loc=` is set.
- Names resolve through the assembly's aliases, and may be
  [globs](#glob-region-names) or [`genome`](#the-genome-entry).
- It is the simple-URL form of the spec's [`regions`](#fields-every-view-takes).

### &highlight=

`&highlight=chr1:6000-7000`, a band over the region on every track, with
[&assembly=](#assembly) and [&loc=](#loc).

- Several regions are space-separated (`%20`).
- Always pass `&assembly=`. A highlight is stored with an assembly name, and
  every view of that assembly draws it; a saved session keeps them in its
  `highlights` list, where each entry takes `assemblyName`.
- The [highlight list](/docs/user_guides/highlights) shows them, with links back
  to each.
- A URL-encoded JSON object in place of a locstring adds `color` (used as-is,
  alpha included) and `label` (shown beside the chip icon):
  `&highlight={"refName":"11","start":32200274,"end":32203877,"color":"rgba(240,128,128,0.3)","label":"R2_intron"}`.
  Locstrings and JSON objects can be mixed in one value.
- To box one feature by name and sort it to the top of its track, see
  [`featureHighlights`](#live-example-highlight-a-feature-and-sort-it-to-the-top).

### &tracklist=

`&tracklist=true` opens the track selector on load. Default false.

### &nav=

`&nav=false` hides the linear genome view's navigation bar. Default true.

### &tracks=

`&tracks=gene_track,vcf_track`, a comma-separated list of trackIds from the
config. A trackId added by `&sessionTracks=` can be named here too.

### &sessionTracks=

Adds track configs to the session from the URL. A track over a data file needs
no `type` or `adapter`, since the extension gives both, but its assembly must be
named ([the shortest track](/docs/config_guides/tracks#the-shortest-track)):

```text
&sessionTracks=[{"trackId":"reads","uri":"https://example.com/sample.bam","assemblyNames":["hg38"]}]
```

A track with no data file, such as BLAST hits included inline as a
`FromConfigAdapter`, takes the full form.
[Live link](https://jbrowse.org/code/jb2/main/?config=test_data/volvox/config.json&loc=ctgA:1-800&assembly=volvox&tracks=gff3tabix_genes,volvox_filtered_vcf,volvox_microarray,volvox_cram,url_track&sessionTracks=[{"type":"FeatureTrack","trackId":"url_track","name":"URL%20track","assemblyNames":["volvox"],"adapter":{"type":"FromConfigAdapter","features":[{"uniqueId":"one","refName":"ctgA","start":100,"end":200,"name":"Boris"}]}}]),
whose value pretty-printed is:

```json
[
  {
    "type": "FeatureTrack",
    "trackId": "url_track",
    "name": "URL track",
    "assemblyNames": ["volvox"],
    "adapter": {
      "type": "FromConfigAdapter",
      "features": [
        {
          "uniqueId": "one",
          "refName": "ctgA",
          "start": 100,
          "end": 200,
          "name": "Boris"
        }
      ]
    }
  }
]
```

### &sessionName=

`&sessionName=My%20Custom%20Session` names the session in the header bar, for
any launch type but [`&session=local-`](#sessionlocal-), which keeps the name
the session is saved under. Without it:

- a [`&hubURL=`](#huburl) link is named after its first hub
- a session the link holds, or the config's `defaultSession`, keeps its own name
- a link that opens a view gets a name with the time in it

### &tour=

`&tour=` holds a route through the app as JSON: a `goal`, and `steps` that each
name what to act on. JBrowse rings each step's target, says what to do there,
and moves to the next step once it is done.

```json
{
  "goal": "Highlight a region",
  "steps": [
    {
      "type": "click",
      "selector": "[data-testid=\"view_menu_icon\"]",
      "say": "Open the view menu"
    },
    { "type": "click", "text": "Highlights" },
    { "type": "type", "text": "Add label...", "value": "PTEN" },
    { "type": "press", "key": "Enter" }
  ],
  "done": "The highlight is named"
}
```

- A step's `type` is `click`, `rightclick`, `hover`, `type` (with a `value`),
  `press` (with a `key`) or `drag`.
- A target is a CSS `selector`, a control's visible `text`, or an `anchor` at a
  locus: `{ "loc": "chr10:89,620,000", "trackId": "genes" }`. A `drag` takes a
  `fromAnchor` and a `toAnchor`.
- `say` is shown with its step, and `done` after the last step.
- The **Try it live** link under a video in these docs opens its session with
  the video's route as the tour.
- A tour does not play beside `&adminKey=`.

### &hubURL=

`&hubURL=https://example.com/hub.txt&config=none`

- Loads one or more UCSC track hubs (comma-separated) as a session, with
  `?config=none` for an assembly hub, which supplies the assemblies and tracks.
- `&assembly=` and `&loc=` open the hub at a place; `&assembly=` is required,
  since it names the hub genome `&loc=` resolves against:
  `?config=none&hubURL=https://example.com/hub.txt&assembly=GCF_019202715.1&loc=chr1:1-100000`.
- `&sessionTracks=` registers into the hub session, so `&tracks=` can name one
  of them beside the hub's own.
- Each hub opens with a single linear genome view. For several views, a
  workspace layout or a dotplot, put the hub in a session spec's
  [`sessionConnections`](#session-spec).
- [](/docs/user_guides/connections#opening-a-hub-by-url) covers opening hubs by
  hand too.

### &renderer=

`&renderer=webgl` pins the drawing backend, overriding detection: `webgpu`,
`webgl`, or `canvas2d` (alias `canvas`). A pin never falls through, so a backend
that cannot start shows an error on every track. It is a debugging aid
([my tracks are blank](/docs/troubleshooting#my-tracks-are-blank-or-render-incorrectly)),
and JBrowse Desktop takes the same choice as
[`--renderer`](/docs/user_guides/desktop#launching-from-the-command-line).

### &safeMode

`&safeMode`, bare, loads without the plugins this browser
[keeps for this configuration](/docs/user_guides/plugin_store#keeping-a-plugin-for-every-visit),
for one load only. Use it when a plugin crashes the app before any menu is on
screen; the fatal error dialog offers the same thing as a button.

### Navigating within the default session

`&extendSession=true` applies the link to the config's `defaultSession` instead
of replacing it:

```text
?extendSession=true&loc=chr1:100000-200000&tracks=vcf_track
```

- `&loc=`, `&regions=`, `&tracks=`, `&highlight=`, `&nav=` and `&tracklist=`
  apply to the first linear genome view of that session. `&tracks=` and
  `&highlight=` add to the ones it opens with.
- `&assembly=` is needed only when that view shows no assembly and the config
  has several.
- `&sessionTracks=` adds its track configs to the session, and `&tracks=` can
  name them.
- With no linear genome view in the session, a notice names the parameters that
  were not applied.

## Launch precedence

A link can contain several of these at once, and they do not combine: one
decides what opens and the rest are layered onto it or dropped. Highest first:

- **`&session=`**, in any form (`spec-`, `share-`, `encoded-`, `json-`,
  `local-`). A value matching none of those prefixes is an error.
- **`&hubURL=`**. A link with both a hub and `&loc=` navigates inside the hub,
  `&extendSession=true` or not.
- **`&extendSession=true`** beside any of the parameters it
  [takes](#navigating-within-the-default-session), which then apply to the
  config's `defaultSession`.
- **`&loc=`/`&assembly=`** alone open a fresh single linear genome view.
- A link with none of these opens the config's `defaultSession`.

`?config=`, `&sessionName=`, `&renderer=`, `&tour=` and `&safeMode` sit outside
the ranking and apply to whichever launch wins. `&sessionTracks=` applies to the
hub launch, to the bare shorthand and to `&extendSession=true`. A `&session=`
lists its tracks itself, so `&sessionTracks=` adds none there.

## Session spec

A session spec is the session as JSON in the URL, the value of `&session=`
prefixed `spec-`:

```text
&session=spec-{"views":[{"type":"LinearGenomeView","assembly":"volvox","loc":"ctgA:1-5100"}]}
```

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-5100",
      "type": "LinearGenomeView",
      "tracks": [
        "gff3tabix_genes",
        "volvox_filtered_vcf",
        "volvox_microarray",
        "volvox_cram"
      ]
    }
  ]
}
```

- Each view object lists the keys it launches with, written directly on the
  view. A `defaultSession` in a config uses the same object
  ([](/docs/automating#where-the-view-object-goes)), so a view moves between a
  spec, a config and an `addView` call unchanged.
- `views` takes several views, opened together. `loc` is optional; omitting it
  shows the whole genome. Other view types take other keys: a dotplot takes two
  assemblies.
- Each view's `type` dispatches to a `LaunchView-<type>`
  [extension point](/docs/developer_guides/extension_points), which is how
  [plugins](#plugin-provided-view-types) add launchable view types.

### Session-wide fields

Four top-level arrays add to the session the views open into, applied in this
order so each can name what the ones before it registered:

- `sessionAssemblies` registers assemblies. With `?config=none` a spec is then
  fully self-contained: a novel assembly, its tracks, and the views over them.
- `sessionConnections` attaches connections, UCSC track hubs or JBrowse hubs,
  and waits for each to finish fetching before launching the views, so a view
  can name an assembly or trackId the connection supplies. An empty
  `"views": []` leaves the connection to open a view, as [`&hubURL=`](#huburl)
  does without `&assembly=`.
- `sessionTracks` registers track configs, the spec form of `&sessionTracks=`.
- `views`, then a `layout` that tiles them into a
  [workspace](#tiled-views--workspaces). `views` is the one required key.

`sessionName` names the session, and [`&sessionName=`](#sessionname) in the same
link wins over it. Any other top-level key is reported and ignored.

Everything a session holds this way stays with the session: opening the link
never writes into the `config.json` the instance serves.

```json
{
  "sessionAssemblies": [
    {
      "name": "my_assembly",
      "uri": "https://example.com/my_assembly.2bit"
    }
  ],
  "sessionTracks": [
    {
      "type": "FeatureTrack",
      "trackId": "my_track",
      "name": "My track",
      "assemblyNames": ["my_assembly"],
      "adapter": { "type": "FromConfigAdapter", "features": [] }
    }
  ],
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "my_assembly",
      "tracks": ["my_track"]
    }
  ]
}
```

```json
{
  "sessionConnections": [
    {
      "type": "UCSCTrackHubConnection",
      "connectionId": "my_hub",
      "name": "My hub",
      "hubTxtLocation": { "uri": "https://example.com/hub.txt" }
    }
  ],
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "GCF_019202715.1",
      "loc": "chr1:1-100000"
    }
  ]
}
```

### Fields every view takes

- `id` pins the created view's id so another view in the same spec can point at
  it (an MsaView's `connectedViewId`). It is the one key the launcher reserves;
  the rest of what every view takes comes from `BaseViewModel` and appears in
  each view's table below, `displayName` among them.
- `regions` is the spec form of [`&regions=`](#regions). It works on the linear
  genome view, the [circular view](#circular-view), each axis of a
  [dotplot](#dotplot-view) and each row of a
  [synteny view](#linear-synteny-view). Volvox showing its two contigs, order
  reversed:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "regions": ["ctgB", "ctgA"],
      "tracks": ["gff3tabix_genes"]
    }
  ]
}
```

#### Glob region names

An entry containing `*` is a glob matched against the refName, so `["*_hap1"]`
covers sixteen scaffolds in one entry and survives the assembly being rebuilt.

- `*` is the only metacharacter; regex punctuation in a refName (`chr1.1`,
  `scaffold[2]`) matches literally.
- A glob contributes its matches in the assembly's order; exact names contribute
  in the order written, and entries already taken are skipped, so
  `["chr1_hap1", "*_hap1"]` reads as "chr1 first, then the rest of hap1".
- Globs match aliases and match case-insensitively, the same as an exact entry.
  A name matching nothing is dropped, and a list matching nothing at all is
  reported.
- There is no negation, and on a UCSC-style assembly `chr*` also takes
  `chrUn_GL000195v1` and `chr1_KI270706v1_random`, while `chr1*` takes `chr10`
  through `chr19`. Globs suit name families an assembly separates (`*_hap1`,
  `*_MATERNAL`, `*_alt`); a main-chromosome subset is best written as a list, or
  as [`genome`](#the-genome-entry).
- The dotplot and synteny import forms put the same syntax in a text box beside
  each assembly.

#### The genome entry

The entry `genome` names an assembly's whole genome, in assembly order.

- Where the assembly's `refNameAliases` is an NCBI sequence report
  (`sequence_report.tsv` or `_assembly_report.txt`), that is the sequences the
  report calls assembled molecules: chromosomes and linkage groups, plasmids,
  organelle genomes and segments.
- Unlocalized and unplaced scaffolds, alts and patches are left out, so
  `["genome", "chrUn_GL000195v1"]` adds one unplaced scaffold.
- A whole-genome view given no names opens the same set, and `["*"]` opens every
  sequence.
- On an assembly whose aliases state no roles, `genome` names every sequence.
- A contig really named `genome` wins, as an exact name beats a glob.

#### Advanced track configuration

A `tracks` entry is a trackId string, or an object with initial display state:

```json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-5100",
      "type": "LinearGenomeView",
      "tracks": [
        "simple_track_id",
        {
          "trackId": "my_bam_track",
          "type": "LinearAlignmentsDisplay",
          "height": 300
        },
        {
          "trackId": "my_wiggle_track",
          "encoding": {
            "y": { "scale": { "domainMin": 0, "domainMax": 100 } }
          }
        }
      ]
    }
  ]
}
```

- Beside `trackId` goes anything the display's menu offers: `type` to pick a
  display, `height`, `encoding.color` (a field, or a `value` holding a CSS color
  or a `jexl:` expression), `encoding.y` on a quantitative track
  ([](/docs/config/ychannel)), `forceLoad` to render past the "too much data"
  gate ([](/docs/config/baselineardisplay/#slot-forceload)).
- `trackSnapshot` sets track state such as `pinned: true`.
- The older form, with the display's settings nested under `displaySnapshot`,
  still works.
- `modifiers` takes the [jb2export](/docs/jbrowse-img#track-modifiers) command
  line's track options, such as
  `["color:strand", "sort:base", "rows.axis.width=150"]`. A linear genome view
  applies them over the entry's other settings once it has navigated, so `sort:`
  pivots at the view's center.

### Linear genome view

A `LinearGenomeView` object takes the
[simple params](#linear-genome-view-simple) plus `grow`, which pads `loc` by
that fraction on each side (`0.2` pads 20%), and `showHitTrack`, which sets
whether a `loc` that is a gene name also opens the track the name was found in
(by default, only when the view lists no `tracks`). Beyond those it takes any
property the state model declares.

#### Linear genome view properties

<!-- BEGIN GENERATED SPEC_KEYS LinearGenomeView -->

**Launch keys**, resolved once on attach and then discarded, because they have
no direct representation in the view's state — `assembly`, `grow`, `highlight`,
`loc`, `nav`, `regions`, `showHitTrack`, `tracklist`. The view also takes `id`,
`tracks` and the properties below. JBrowse ignores a key it does not recognize
and names it, in an error notice for a session spec and in a console warning for
a `defaultSession`.

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`axis`](/docs/models/lineargenomeview#property-axis) | The ruler's guide, a [](/docs/config/lineargenomeviewaxis) object: `{ grid: false }` stops its ticks running down through the tracks. |
| [`centerLine`](/docs/models/lineargenomeview#property-centerline) | the line down the middle of the view, drawn under `{ show: true }`. A config or a link can set it, and a session saved from the app leaves it out; its default is this browser's last choice. |
| [`cytobands`](/docs/models/lineargenomeview#property-cytobands) | the ideogram bands in the overview, left out under `{ show: false }`; the default is this browser's last choice. The `effectiveShowCytobands` getter is whether they draw, which also takes an assembly that has them. |
| [`displayedRegions`](/docs/models/lineargenomeview#property-displayedregions) | currently displayed regions, can be a single chromosome, arbitrary subsections, or the entire set of chromosomes in the genome. The entire set is not advised if your assembly is very fragmented |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`emptyMessage`](/docs/models/lineargenomeview#property-emptymessage) | the "No tracks active" placeholder, a [](/docs/config/viewpart) object: `{ show: false }` suits an embed that opens with no tracks on purpose |
| [`header`](/docs/models/lineargenomeview#property-header) | the bar above the tracks — location box, navigation buttons — and the overview strip below it, a [](/docs/config/lineargenomeviewheader) object: `{ show: false }` drops both, `{ overview: { show: false } }` the strip alone |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`scalebarOnly`](/docs/models/lineargenomeview#property-scalebaronly) | when true, only the header and coordinate scalebar are rendered |
| [`trackLabels`](/docs/models/lineargenomeview#property-tracklabels) | how to display the track labels: "overlapping", "offset", "hidden", or "" for the LinearGenomeViewPlugin config default (see `effectiveTrackLabels` and https://jbrowse.org/jb2/docs/config/lineargenomeviewconfigschema/) |
| [`trackOutlines`](/docs/models/lineargenomeview#property-trackoutlines) | the border around each track, left out under `{ show: false }`; the default is this browser's last choice |
| [`translation`](/docs/models/lineargenomeview#property-translation) | how coding features show their translation: `{ frame: true }` colors CDS segments by reading frame |
| [`windowStartBp`](/docs/models/lineargenomeview#property-windowstartbp) | Left edge of the viewport in linearized bp (the concatenated `displayedRegions`, without padding). May be negative when scrolled past the left end. |
| [`windowWidthBp`](/docs/models/lineargenomeview#property-windowwidthbp) | Width of the viewport in bp; zero until a width has been measured. `bpPerPx` is `windowWidthBp / width`. |
| [`zoomOf`](/docs/models/lineargenomeview#property-zoomof) | id of another LinearGenomeView in the session that this view is a close-up of: the source marks this view's extent, and this view draws a connector strip from that mark down to its own width |

<!-- END GENERATED SPEC_KEYS LinearGenomeView -->

- `bpPerPx` and `offsetPx`, the zoom and the horizontal scroll, are accepted
  too, and converted to the window fields above. Use them only to reproduce a
  viewport to the pixel, since `loc` survives an assembly whose regions were
  rebuilt. The declared property `legacyBpPerPx` belongs to that conversion, so
  leave it out.
- `displayedRegions` gives the regions the view lays out as full
  `{refName, start, end, assemblyName}` objects, which is the form for showing
  part of a chromosome; `regions` names whole ones.
- `centerLine` (off), `cytobands` (on), `trackOutlines` (on), `translation` and
  `trackLabels` start from the visitor's last choice, so write them in a link
  that has to look the same for everyone.
- A link or saved spec written for v4 still works: the view converts each of
  v4's names below to the member that replaced it, and the new name wins where a
  link writes both.

  | v4                         | Now                                     |
  | -------------------------- | --------------------------------------- |
  | `hideHeader: true`         | `header: { show: false }`               |
  | `hideHeaderOverview: true` | `header: { overview: { show: false } }` |
  | `hideNoTracksActive: true` | `emptyMessage: { show: false }`         |
  | `showCenterLine`           | `centerLine: { show }`                  |
  | `showCytobandsSetting`     | `cytobands: { show }`                   |
  | `showTrackOutlines`        | `trackOutlines: { show }`               |
  | `showGridlines`            | `axis: { grid }`                        |
  | `colorByCDS`               | `translation: { frame }`                |

- `highlightsVisible` and `labelsVisible` were v4's per-view highlight toggles,
  which are session-wide now. The view accepts and drops them.
- `trackSelectorType` is a key every v2.10–v4.3.0 view saved and nothing read.
  The view accepts it and drops it, so an old link or session still opens.

#### Live example: alignments display settings

An alignments track colored by insert size and pair orientation, with
soft-clipped bases shown and an enlarged height. Swapping `pileup.softclips` for
`pileup.connectors` draws a connector between the mates of each aberrant pair
and across split-read junctions:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-10000",
      "type": "LinearGenomeView",
      "tracks": [
        {
          "trackId": "volvox_sv_cram",
          "height": 250,
          "pileup": { "softclips": { "show": true } },
          "encoding": { "color": "insertSizeAndOrientation" }
        }
      ]
    }
  ]
}
```

#### Live example: feature track color

`encoding.color` on a feature track's display takes a `value` holding a CSS
color, or a `jexl:` expression such as
`"jexl:get(feature,'type')=='gene'?'blue':'gray'"` to color per feature:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-50000",
      "type": "LinearGenomeView",
      "tracks": [
        {
          "trackId": "gff3tabix_genes",
          "encoding": { "color": { "value": "green" } }
        }
      ]
    }
  ]
}
```

#### Live example: highlight a feature, and sort it to the top

[`&highlight=`](#highlight) paints a band over a region across every track. To
box one feature at whatever row the track's layout puts it, set
`featureHighlights` on the display, the same state the right-click "Highlight
feature" item and a feature search write
([`LinearBasicDisplay`](/docs/models/linearbasicdisplay#property-featurehighlights),
`LinearVariantDisplay`, and every other feature display):

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "loc": "ctgA:1-50000",
      "type": "LinearGenomeView",
      "tracks": [
        {
          "trackId": "gff3tabix_genes",
          "height": 200,
          "featureHighlights": [{ "refName": "ctgA", "name": "EDEN" }]
        }
      ]
    }
  ]
}
```

- A declarative highlight also sorts its feature to a top row of the track,
  ahead of the row packer's order, and holds it there across pan and zoom.
- **By name**, `{"refName": "ctgA", "name": "EDEN"}`, matched exactly and
  case-insensitively within that refName. Prefer this. A name that is ambiguous
  (a gene and its same-named transcript) boxes both.
- **By span**, `{"refName": "ctgA", "start": 1049, "end": 9000}`, matched on the
  record's exact `end`. `start` is 0-based, and the 1050 a location box shows
  for it (`ctgA:1,050-9,000`) matches too. An entry with both forms falls back
  to `name` when the span misses.
- A span that resolves to nothing logs a console warning once data covering it
  has loaded; a name that resolves to nothing logs no warning. The
  clear-highlights button in the view header removes them.

### Circular view

The circular view shows the whole genome, so there is no `loc`. It takes
`assembly`, `tracks`, `regions` (which chromosomes get an arc, in that order,
[globs](#glob-region-names) allowed) and `height`, which sizes the drawing since
the circle auto-fits its container.

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "assembly": "volvox",
      "type": "CircularView",
      "tracks": ["volvox_sv_test"]
    }
  ]
}
```

#### Circular view properties

<!-- BEGIN GENERATED SPEC_KEYS CircularView -->

**Launch keys**, which name something to do on load rather than state the view
holds:

<!-- prettier-ignore -->
| Launch key | What it does |
| --- | --- |
| `assembly` | the assembly whose chromosomes the circle draws, or the assemblies, in the order their slices are laid out — a synteny ribbon plot wants both ends of its alignments on the circle. Optional because a spec view is untyped user input; without one the view opens on its import form |
| `autoDiagonalize` | On a circle of two genomes with a synteny track, reorder the second genome's chromosomes to follow the first's and lay them out mirrored, so the ribbons form a band of parallel arcs instead of crossing at the center. The figure is hidden behind a "Reordering chromosomes" screen during the wait. Same key and same pass as the linear synteny view's and the dotplot's |
| `regions` | whole chromosomes to draw, in this order; the rest of the assembly's contigs are left off the circle. A list applies to every assembly on the circle, and `[{ assembly: 'hg38', refNames: ['chr1'] }]` restricts each assembly it names separately, leaving one it does not name whole |

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`encoding`](/docs/models/trackcolorsmixin#property-encoding) | The channels every track in the view paints with, a [](/docs/config/syntenyencoding) object. Its `color` is a [](/docs/config/syntenycolor) channel: `"strand"`, `"query"`, `"reference"`, `"track"`, a measurement (`identity`, `mapq`, `dnds`) or a column the tracks declare, with `scale.domain` ordering a text column's labels, `scale.range` coloring them and `scale.names` naming them in the key, `scale.range` or `scale.scheme`, `scale.reverse` and pinned ends reshaping a ramp, `scale.type: 'threshold'` binning a number at `scale.domain`'s cuts, and `scale.type: 'ordinal'` painting a column's numbers one color each; `{ value }` paints every alignment. Unset, the view's default paints: `query` on the circular view, the default scheme elsewhere. Its `opacity` is a [](/docs/config/syntenyopacity) channel. |
| [`filter`](/docs/models/syntenyfiltermixin#property-filter) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries an alignment must all pass. A field is any field `color` takes, or `length`, the alignment's bp on its own axis: `[{ field: 'length', gte: 10000 }]` clears a whole-genome hairball. A filter edit recolors and refetches nothing. |
| [`height`](/docs/models/circularview#property-height) | the figure's height in px, which sizes the fitted circle; the strip of controls above it is not counted. Left at its default in a multi-view session, the view opens square to its width |
| [`importForm`](/docs/models/circularview#property-importform) | the form a view with nothing to show opens on, a [](/docs/config/viewpart) object: `{ show: false }` never shows it, even on an error, for an embed that picks the assembly itself (the SV inspector) |
| [`legend`](/docs/models/circularview#property-legend) | the key naming each track's ring, chords or ribbons in the corner, a [](/docs/config/hiddenlegend) object: `{ show: true }` draws it |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`minimumRadiusPx`](/docs/models/circularview#property-minimumradiuspx) | how far out the circle may zoom, as the smallest radius it shrinks to; it caps bpPerPx |
| [`minVisibleWidth`](/docs/models/circularview#property-minvisiblewidth) | arcs thinner than this many pixels are elided instead of drawn, so a few thousand unplaced contigs do not become a ring of hairlines |
| [`offsetRadians`](/docs/models/circularview#property-offsetradians) | the figure's rotation in radians, the linear view's offsetPx |
| [`paddingPx`](/docs/models/circularview#property-paddingpx) | the least margin between the circle and the edge of the figure, which grows to what its labels need |
| [`panX`](/docs/models/circularview#property-panx) | how far right of the view's middle the circle's centre sits, in px, which a zoom moves and a fit puts back to 0 |
| [`panY`](/docs/models/circularview#property-pany) | `panX` downward |
| [`parkedColors`](/docs/models/parkedcolormixin#property-parkedcolors) | By color object, the field the last write away from one left, with its members |
| [`render`](/docs/models/syntenyfademixin#property-render) | How the ribbons rasterize, a [](/docs/config/syntenyrender) object: `antialias` fades a sub-pixel ribbon by its on-screen width, so an unfiltered whole-genome view doesn't read as a full-opacity hairball. Unset, it fades once sub-pixel ribbons dominate a display and leaves a sparse comparison at full alpha; `true` and `false` fix it. Resolved view-wide by `fadeThinAlignments`. `declutter: false` draws the alignments too short to see, which are hidden otherwise. |
| [`resizeHandle`](/docs/models/circularview#property-resizehandle) | the handle on the bottom edge, a [](/docs/config/viewpart) object: `{ show: false }` suits an embed that sizes the view itself |
| [`spacingPx`](/docs/models/circularview#property-spacingpx) | the gap drawn between adjacent chromosome arcs |
| [`trackColors`](/docs/models/trackcolorsmixin#property-trackcolors) | trackId -> explicit color under `encoding.color: 'track'`. Absent means the track takes an automatic slot from the palette. |
| [`trackSelectorButton`](/docs/models/circularview#property-trackselectorbutton) | the track selector button in the controls strip, a [](/docs/config/viewpart) object: `{ show: false }` suits an embed that picks the tracks itself |
| [`zoomedBpPerPx`](/docs/models/circularview#property-zoomedbpperpx) | the base-pairs per pixel a zoom left the circle at, capped by `minimumRadiusPx`. Unset, the circle fits its box at every size; Reset view and new regions unset it |

<!-- END GENERATED SPEC_KEYS CircularView -->

`zoomedBpPerPx` and `offsetRadians` are the circle's zoom and rotation, and
`panX` and `panY` bring part of a zoomed circle into view. Zoom and pan hold
beside `displayedRegions`; a view opened by `assembly` fits its circle. A link
that spells the zoom `bpPerPx`, with `autoFit` set to `false`, still opens on
it, and `trackSelectorType`, which v2.10–v4.3.0 saved on every view, is dropped.

### Dotplot view

```json live config=test_data/volvox/config_main_thread.json
{
  "views": [
    {
      "type": "DotplotView",
      "views": [
        {
          "assembly": "volvox"
        },
        {
          "assembly": "volvox"
        }
      ],
      "tracks": ["volvox_fake_synteny"]
    }
  ]
}
```

- `views[0]` is the horizontal axis and `views[1]` the vertical. Each takes an
  optional `loc` to navigate that axis; omit it for a whole-genome overview.
- Each also takes `regions`, which changes what the axis displays at all where
  `loc` navigates within it. A haplotype-resolved assembly shown whole
  interleaves both haplotypes, and `["*_hap1"]` on one axis plots one haplotype
  against the reference. It is applied before `autoDiagonalize`.

#### Dotplot view properties

<!-- BEGIN GENERATED SPEC_KEYS DotplotView -->

**Launch keys**, which name something to do on load rather than state the view
holds:

<!-- prettier-ignore -->
| Launch key | What it does |
| --- | --- |
| `autoDiagonalize` | After tracks load, automatically run the chromosome diagonalization pass so the bottom/vertical axis follows the top/horizontal axis. The canvas is hidden behind a "Reordering chromosomes…" spinner during the wait, so the user doesn't see an undiagonalized flash. |
| `highlight` | loc-strings ("chr1:100-200"), JSON strings or objects, mirroring the linear genome view's `highlight` |

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`assemblyNames`](/docs/models/dotplotview#property-assemblynames) | the two assemblies being compared, horizontal axis first. A spec normally names these per axis instead, as `views[0].assembly` and `views[1].assembly`. |
| [`axis`](/docs/models/dotplotview#property-axis) | Both genome axes' guide, a [](/docs/config/dotplotaxis) object: `grid` extends each axis' ruler ticks across the plot as faint lines, the way LinearGenomeView's `axis.grid` extends its ruler down over the tracks, and `labels` numbers the major ticks. |
| [`coord`](/docs/models/dotplotview#property-coord) | The coordinate system, a [](/docs/config/syntenycoord) object: `{ ratio: 1 }` keeps hview and vview at one bpPerPx so the plot stays square. Wheel zoom already preserves the ratio; box-zoom and other independent ops trigger an autorun resync. |
| [`data`](/docs/models/syntenyviewmixin#property-data) | What the fetch reads, a [](/docs/config/syntenydata) object: `resolution` picks a tiered file's stored tier. One value for the view, so every track draws at the same tier. |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`encoding`](/docs/models/trackcolorsmixin#property-encoding) | The channels every track in the view paints with, a [](/docs/config/syntenyencoding) object. Its `color` is a [](/docs/config/syntenycolor) channel: `"strand"`, `"query"`, `"reference"`, `"track"`, a measurement (`identity`, `mapq`, `dnds`) or a column the tracks declare, with `scale.domain` ordering a text column's labels, `scale.range` coloring them and `scale.names` naming them in the key, `scale.range` or `scale.scheme`, `scale.reverse` and pinned ends reshaping a ramp, `scale.type: 'threshold'` binning a number at `scale.domain`'s cuts, and `scale.type: 'ordinal'` painting a column's numbers one color each; `{ value }` paints every alignment. Unset, the view's default paints: `query` on the circular view, the default scheme elsewhere. Its `opacity` is a [](/docs/config/syntenyopacity) channel. |
| [`filter`](/docs/models/syntenyfiltermixin#property-filter) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries an alignment must all pass. A field is any field `color` takes, or `length`, the alignment's bp on its own axis: `[{ field: 'length', gte: 10000 }]` clears a whole-genome hairball. A filter edit recolors and refetches nothing. |
| [`height`](/docs/models/dotplotview#property-height) | the height of the plot in pixels |
| [`hview`](/docs/models/dotplotview#property-hview) | the horizontal axis, as a full 1D view state. A spec writes `views[0]` instead, which the launcher resolves into this. |
| [`indels`](/docs/models/dotplotview#property-indels) | The insertions and deletions inside each alignment, a [](/docs/config/syntenyindels) part: `{ show: false }` plots each alignment as one straight segment, and `{ encoding: { opacity: 0 } }` leaves each indel a gap in its line; unset draws each indel's line. |
| [`legend`](/docs/models/syntenyviewmixin#property-legend) | Whether the view draws its color key, a [](/docs/config/legend) object. The key's close button hides it for the current mode only and is never saved. |
| [`lineWidth`](/docs/models/dotplotview#property-linewidth) | Line width in CSS pixels of every alignment in the plot |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`parkedColors`](/docs/models/parkedcolormixin#property-parkedcolors) | By color object, the field the last write away from one left, with its members |
| [`trackColors`](/docs/models/trackcolorsmixin#property-trackcolors) | trackId -> explicit color under `encoding.color: 'track'`. Absent means the track takes an automatic slot from the palette. |
| [`vview`](/docs/models/dotplotview#property-vview) | the vertical axis, the counterpart to `hview`. A spec writes `views[1]`. |

<!-- END GENERATED SPEC_KEYS DotplotView -->

#### Dotplot highlights

`highlight` works as it does on the linear genome view. A region on the
horizontal axis's assembly draws as a vertical band, and one on the vertical
axis's as a horizontal band, so a self-vs-self plot shows both. Include
`assemblyName` to tie a band to one axis of a non-self plot.

```json live config=test_data/volvox/config_main_thread.json
{
  "views": [
    {
      "type": "DotplotView",
      "views": [
        { "assembly": "volvox", "loc": "ctgA:1-50000" },
        { "assembly": "volvox", "loc": "ctgA:1-50000" }
      ],
      "tracks": ["volvox_fake_synteny"],
      "highlight": ["ctgA:5000-15000"]
    }
  ]
}
```

### Linear synteny view

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearSyntenyView",
      "tracks": ["volvox_fake_synteny"],
      "views": [
        {
          "loc": "ctgA:1-30000",
          "assembly": "volvox"
        },
        {
          "loc": "ctgA:1000-31000",
          "assembly": "volvox"
        }
      ]
    }
  ]
}
```

- Each entry in `views` is one genome row, a linear genome view, so it takes the
  [LGV's](#linear-genome-view) keys and launch props (`trackLabels`,
  `translation`), and its `tracks` entries take
  [inline display options](#advanced-track-configuration).
- `regions` restricts a row to a subset of its assembly, with
  [globs](#glob-region-names), so a whole-genome view can put one haplotype on
  each row (`["*_MATERNAL"]` above `["*_PATERNAL"]`). `loc` navigates within
  what a row displays and takes precedence.
- A self-self alignment is allowed.

#### Linear synteny view properties

Top-level fields set the view's initial display state. The same view colored by
strand, with curved ribbons and stronger opacity:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearSyntenyView",
      "tracks": ["volvox_fake_synteny"],
      "encoding": { "color": "strand", "opacity": 0.8 },
      "mark": { "interpolate": "bump" },
      "views": [
        { "loc": "ctgA:1-30000", "assembly": "volvox" },
        { "loc": "ctgA:1000-31000", "assembly": "volvox" }
      ]
    }
  ]
}
```

The v4 spellings `colorBy` and `alpha` still open, as `encoding.color` and
`encoding.opacity`, and the dotplot's `drawCigar` as `indels`. So do the linear
synteny view's `drawCIGAR` as `indels`, `drawCurves` as `mark.interpolate` and
`drawLocationMarkers` as `axis.grid`; `drawCIGARMatchesOnly` is accepted and
dropped, since the view draws indels as gaps by default.

<!-- BEGIN GENERATED SPEC_KEYS LinearSyntenyView -->

**Launch keys**, which name something to do on load rather than state the view
holds:

<!-- prettier-ignore -->
| Launch key | What it does |
| --- | --- |
| `autoDiagonalize` | After tracks load, automatically run the chromosome diagonalization pass so the bottom/vertical axis follows the top/horizontal axis. The canvas is hidden behind a "Reordering chromosomes…" spinner during the wait, so the user doesn't see an undiagonalized flash. |
| `collapseEmptyRows` | Open any genome row the launch gives no tracks collapsed to its ruler. The "No tracks active / Open track selector" block costs ~90px per row, which on a five-row launch is more of the viewport than the ribbons; a row is one click from expanding again (its own ⋮, or the header menu's "Rows" → "Show tracks in all rows"). Off by default so an authored session keeps its rows as written — the launch dialog turns it on, and offers a checkbox to not. |
| `coord` | `{ ratio: 1 }` puts every genome row on one bp/px, the coarsest row's, instead of fitting each to the pane width. The largest genome then fills the frame and the rest are drawn shorter in proportion, so a size difference between rows (polyploidy, a genome duplication) is visible as length rather than hidden by the per-row stretch — and orthologs between two rows line up at the same scale on both. Applied last, after any autoDiagonalize pass. The `SyntenyCoord` object, `{ ratio: 1 }`. |
| `levelHeights` | Pixel height of each synteny strip, one entry per level, or one number for every level. Useful for whole-genome views where the default ~100px is too cramped for the ribbon detail to be readable. |

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`axis`](/docs/models/linearsyntenyview#property-axis) | Each row's ruler guide, a [](/docs/config/linearsyntenyaxis) object: `{ grid: true }` continues the query row's scalebar ticks down through every band, each joined to the coordinate the alignment pairs it with. |
| [`data`](/docs/models/syntenyviewmixin#property-data) | What the fetch reads, a [](/docs/config/syntenydata) object: `resolution` picks a tiered file's stored tier. One value for the view, so every track draws at the same tier. |
| [`diagonalizeAnchorRow`](/docs/models/linearsyntenyview#property-diagonalizeanchorrow) | Which genome row "Re-order chromosomes" keeps as it is: the rows below it are ordered against the row above them, and the rows above it against the row below. It matters wherever the top row is not the one whose order means something: `linkage_groups/alg_stack` stacks six genomes whose linkage groups are the jellyfish row's chromosomes, and anchored on the top row every row below is ordered off a comb jelly instead. |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`encoding`](/docs/models/trackcolorsmixin#property-encoding) | The channels every track in the view paints with, a [](/docs/config/syntenyencoding) object. Its `color` is a [](/docs/config/syntenycolor) channel: `"strand"`, `"query"`, `"reference"`, `"track"`, a measurement (`identity`, `mapq`, `dnds`) or a column the tracks declare, with `scale.domain` ordering a text column's labels, `scale.range` coloring them and `scale.names` naming them in the key, `scale.range` or `scale.scheme`, `scale.reverse` and pinned ends reshaping a ramp, `scale.type: 'threshold'` binning a number at `scale.domain`'s cuts, and `scale.type: 'ordinal'` painting a column's numbers one color each; `{ value }` paints every alignment. Unset, the view's default paints: `query` on the circular view, the default scheme elsewhere. Its `opacity` is a [](/docs/config/syntenyopacity) channel. |
| [`filter`](/docs/models/syntenyfiltermixin#property-filter) | The alignments drawn, a list of [](/docs/config/fieldpredicate) entries an alignment must all pass. A field is any field `color` takes, or `length`, the alignment's bp on its own axis: `[{ field: 'length', gte: 10000 }]` clears a whole-genome hairball. A filter edit recolors and refetches nothing. |
| [`indels`](/docs/models/linearsyntenyview#property-indels) | The insertions and deletions inside each alignment, a [](/docs/config/syntenyindels) part: `{ show: false }` draws each alignment as one block. Each indel is a gap unless `{ encoding: { opacity: 1 } }` paints it in its operation's color. |
| [`legend`](/docs/models/syntenyviewmixin#property-legend) | Whether the view draws its color key, a [](/docs/config/legend) object. The key's close button hides it for the current mode only and is never saved. |
| [`levels`](/docs/models/linearsyntenyview#property-levels) | One synteny band per adjacent pair of `views`, each holding one track list. The track-selector and add-track widgets address a band through `trackContainerFor`. |
| [`mark`](/docs/models/linearsyntenyview#property-mark) | How every band's ribbons draw, a [](/docs/config/syntenymark) object: `{ interpolate: 'bump' }` curves their sides. |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`navigation`](/docs/models/linearsyntenyview#property-navigation) | How a move on one row applies to the others, a [](/docs/config/syntenynavigation) object: `{ follow: true }` has the rows follow the `anchor` row through the alignment. |
| [`offscreen`](/docs/models/linearsyntenyview#property-offscreen) | The marks along both edges of each band for the alignments the view cannot draw a ribbon for, a [](/docs/config/syntenyoffscreen) part: `{ show: false }` removes them and the second query per pair of rows they cost. |
| [`overdrawPx`](/docs/models/linearsyntenyview#property-overdrawpx) | pixels beyond the visible viewport edge that synteny lines are still drawn. Effective up to the pan buffer (`syntenyPanBufferPx`: 2000px, or half the viewport when that is wider) — the worker emits CIGAR detail and location markers only that far, so a larger value draws ribbons whose detail stops partway along them. |
| [`parkedColors`](/docs/models/parkedcolormixin#property-parkedcolors) | By color object, the field the last write away from one left, with its members |
| [`render`](/docs/models/syntenyfademixin#property-render) | How the ribbons rasterize, a [](/docs/config/syntenyrender) object: `antialias` fades a sub-pixel ribbon by its on-screen width, so an unfiltered whole-genome view doesn't read as a full-opacity hairball. Unset, it fades once sub-pixel ribbons dominate a display and leaves a sparse comparison at full alpha; `true` and `false` fix it. Resolved view-wide by `fadeThinAlignments`. `declutter: false` draws the alignments too short to see, which are hidden otherwise. |
| [`trackColors`](/docs/models/trackcolorsmixin#property-trackcolors) | trackId -> explicit color under `encoding.color: 'track'`. Absent means the track takes an automatic slot from the palette. |

<!-- END GENERATED SPEC_KEYS LinearSyntenyView -->

`levels` is accepted because the view declares it; `tracks` fills it and
`levelHeights` sizes them, so use `levels` only to author a band's full state.
`trackSelectorType`, which v2.10–v4.3.0 saved on every view, is accepted and
dropped. A v4.3.0 read-vs-reference view's `viewTrackConfigs`, here and on the
dotplot, move onto the tracks that name them.

#### Linear synteny view (multi-way)

With three or more rows, each track in a flat `tracks` list goes on every band
whose two rows its `assemblyNames` cover. A pairwise track goes on its one band,
and one multi-genome track covers the whole stack:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearSyntenyView",
      "tracks": ["volvox_ins.paf", "volvox_del.paf"],
      "views": [
        { "loc": "ctgA:1-50000", "assembly": "volvox_ins" },
        { "loc": "ctgA:1000-50000", "assembly": "volvox" },
        { "loc": "ctgA:1000-44000", "assembly": "volvox_del" }
      ]
    }
  ]
}
```

- A track that covers no band, or whose config names no `assemblyNames`, is
  reported and not drawn.
- A list of lists names each band's tracks instead, `tracks[i]` between rows `i`
  and `i + 1`. Use it to give a band a different track than its coverage picks,
  or none.
- An entry can also be [an object](#advanced-track-configuration), here and on
  the dotplot, or a whole track config with its `assemblyNames`, for a track the
  config file does not list.

### Breakpoint split view

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "BreakpointSplitView",
      "views": [
        {
          "loc": "ctgA:1-5000",
          "assembly": "volvox",
          "tracks": ["volvox_cram"]
        },
        {
          "loc": "ctgB:1-5000",
          "assembly": "volvox",
          "tracks": ["volvox_cram"]
        }
      ]
    }
  ]
}
```

`views` lists the two or more linear genome views that make up the split view,
each with a location, an assembly and tracks. Beside `views`, the spec accepts
every setting the view's menu offers:

<!-- BEGIN GENERATED SPEC_KEYS BreakpointSplitView -->

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`header`](/docs/models/breakpointsplitview#property-header) | the view's own header bar, above the panels' own, a [](/docs/config/viewpart) object: `{ show: false }` drops it |
| [`linkViews`](/docs/models/breakpointsplitview#property-linkviews) | sync scroll and zoom across the panels, so panning one pans them all |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |

<!-- END GENERATED SPEC_KEYS BreakpointSplitView -->

### Spreadsheet view

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "SpreadsheetView",
      "uri": "test_data/volvox/volvox.filtered.vcf.gz",
      "assembly": "volvox"
    }
  ]
}
```

<!-- BEGIN GENERATED SPEC_KEYS SpreadsheetView -->

**Launch keys**, which name something to do on load rather than state the view
holds:

<!-- prettier-ignore -->
| Launch key | What it does |
| --- | --- |
| `assembly` | the assembly the sheet's rows are read against. With only this and no `uri`, the view opens on its import form with that assembly already selected rather than the first one in the config |
| `baseUri` | what a relative `uri` resolves against. A config loaded from a URL gets this beside every `uri` in it, a `defaultSession` view's included, so the sheet's file resolves against the config the way a track's does |
| `fileType` | the file's format. Otherwise detected from the extension, falling back to VCF, so name it for a file the extension does not identify |
| `filterText` | search-box text, applied once the file is loaded |
| `svEventFilter` | the rearrangement event to open the sheet narrowed to: a value of the file's `INFO.EVENT`, matched whole. It narrows only an event the event dropdown offers, one spanning more than one junction |
| `svTypeFilter` | the SV types to open the sheet narrowed to, such as `["BND", "INV"]`, as the file's SVTYPE spells them; `TRA` and `BND` are one type here. A type the file has no record of narrows nothing |
| `track` | the trackId of a VCF, BED, BEDPE or STAR-Fusion track of the session to read in place of a `uri`, wherever its file is. `assembly` and `fileType` can then be left out |
| `uri` | the file to load into the sheet. A spec view is untyped user input, so this can be absent, and the view then opens on the import form |

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`drilldownTracks`](/docs/models/spreadsheetview#property-drilldowntracks) | trackIds the views a row opens start with, beside the loaded file's own track: the tumor and normal alignments, a coverage track, an assembly's synteny track |
| [`height`](/docs/models/spreadsheetview#property-height) | the height of the sheet in pixels |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`resizeHandle`](/docs/models/spreadsheetview#property-resizehandle) | the handle on the bottom edge, a [](/docs/config/viewpart) object: `{ show: false }` suits an embed that sizes the view itself |

<!-- END GENERATED SPEC_KEYS SpreadsheetView -->

`fileType` is one of `VCF`, `BED`, `BEDPE` or `STAR-Fusion`, for a URL whose
name does not say. JBrowse recognizes a STAR-Fusion file by its `#FusionName`
header.

### SV inspector

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "SvInspectorView",
      "uri": "test_data/volvox/volvox.dup.vcf.gz",
      "assembly": "volvox"
    }
  ]
}
```

The circular half draws the rows the spreadsheet half's filter leaves, so
`filterText` makes a chord subset reachable from a link.

<!-- BEGIN GENERATED SPEC_KEYS SvInspectorView -->

**Launch keys**, which name something to do on load rather than state the view
holds:

<!-- prettier-ignore -->
| Launch key | What it does |
| --- | --- |
| `assembly` | the assembly both halves are read against. With only this and no `uri`, the view opens on its import form with that assembly already selected rather than the first one in the config |
| `baseUri` | what a relative `uri` resolves against. A config loaded from a URL gets this beside every `uri` in it, a `defaultSession` view's included, so the sheet's file resolves against the config the way a track's does |
| `drilldownTracks` | trackIds every view a row or chord opens starts with, beside the callset's own track: the tumor and normal alignments, a coverage track, an assembly's synteny track |
| `fileType` | the file's format. Otherwise detected from the extension, falling back to VCF, so name it for a file the extension does not identify |
| `filterText` | search-box text for the spreadsheet half, applied once the file is loaded. The circular half draws the rows it leaves, so this makes a chord subset reachable from a link |
| `svEventFilter` | the rearrangement event to open the sheet narrowed to: a value of the file's `INFO.EVENT`, matched whole. It narrows only an event the event dropdown offers, one spanning more than one junction |
| `svTypeFilter` | the SV types to open the sheet narrowed to, such as `["BND", "INV"]`, as the file's SVTYPE spells them; `TRA` and `BND` are one type here. A type the file has no record of narrows nothing |
| `track` | the trackId of a VCF, BED, BEDPE or STAR-Fusion track of the session to read in place of a `uri`, wherever its file is. `assembly` and `fileType` can then be left out |
| `uri` | the file to load into the sheet. A spec view is untyped user input, so this can be absent, and the view then opens on the import form |

**Properties**, which are whatever the state model declares and the view
restores natively:

<!-- prettier-ignore -->
| Property | What it does |
| --- | --- |
| [`displayName`](/docs/models/baseviewmodel#property-displayname) | displayName is displayed in the header of the view, or assembly names being used if none is specified |
| [`height`](/docs/models/svinspectorview#property-height) | height of the whole view in pixels |
| [`minimized`](/docs/models/baseviewmodel#property-minimized) | collapse the view to its header bar and keep it in the session |
| [`onlyDisplayRelevantRegionsInCircularView`](/docs/models/svinspectorview#property-onlydisplayrelevantregionsincircularview) | draw only the chromosomes the visible rows touch |
| [`spreadsheetWidthFraction`](/docs/models/svinspectorview#property-spreadsheetwidthfraction) | share of the view's width given to the spreadsheet |

<!-- END GENERATED SPEC_KEYS SvInspectorView -->

### Plugin-provided view types

A plugin makes its view launchable by registering a `LaunchView-<type>`
[extension point](/docs/developer_guides/extension_points). Once the plugin is
loaded, through the config's `plugins`, a hosted config, or a session's
[`sessionPlugins`](#loading-a-plugin-from-a-url), a spec launches its view by
`type`. Each plugin's launch-parameters page lists its fields:

- `ProteinView` from
  [`jbrowse-plugin-protein3d`](https://github.com/GMOD/jbrowse-plugin-protein3d/blob/main/docs/launching.md#parameters)
  (`gene`, `variant`, `uniprotId`, `pdbId`, `url`, `structures`, `transcriptId`,
  `connectedView`, and figure keys such as `marks` and `camera`).
- `MsaView` from
  [`jbrowse-plugin-msaview`](https://github.com/GMOD/jbrowse-plugin-msaview/blob/main/docs/launching.md#parameters)
  (`msa`, `tree`, `msaFileLocation`, `connectedViewId`, `connectedTranscript`).

This spec opens a structure on a variant. `variant` is a VCF record's position
and alleles on the genome's forward strand, which JBrowse translates on the
transcript of `gene` to label the codon and the residue:

```json live config=https://jbrowse.org/ucsc/canFam4/config.json
{
  "views": [
    {
      "type": "ProteinView",
      "gene": "SOD1",
      "pdbId": "7WX0",
      "variant": "chr31:27123057 G>A",
      "sideBySide": false,
      "connectedView": { "loc": "chr31:27123013-27123103" }
    }
  ]
}
```

A `structures` array, such as
`[{ "uniprotId": "P04637" }, { "pdbId": "1TUP" }]`, opens several structures
superposed, each mapped to the same `transcriptId`.

Both plugins publish what a launch resolved as `view.report`, which the
live-model guide's [plugin views](/docs/agents_live_model#plugin-views) section
describes.

### Tiled views / Workspaces

A spec's `layout` arranges its views into a tiled workspace. It is a tree of two
kinds of node:

- a **panel**, with a `views` array of indices into the spec's `views`, or of
  view ids the spec pinned with [`id`](#fields-every-view-takes), stacked
  vertically
- a **container**, with `children` and a `direction`: `"horizontal"`,
  `"vertical"` or `"tabs"` (one tab group, one child visible at a time)

- An index names every view its entry created. A
  [`ProteinView`](#plugin-provided-view-types) with a `connectedView` opens its
  genome view and then the structure, so its index is the pair, stacked; an id
  places one of them alone.
- Containers nest arbitrarily deep.
- A view goes in one panel, and a view the layout never names joins the first.
- An index past the end, or an id no view in the spec has, is reported and left
  out of the layout.
- A key other than `views`, `children`, `direction` and `size` is reported, and
  the views stay stacked.
- `jb.session.layoutViews(layout)` takes the same tree in a running session,
  counting indices into `jb.session.views`
  ([the live model guide](/docs/agents_live_model)).

Views 0 and 1 stacked in a left panel taking 70% of the width, view 2 alone on
the right:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:1-5000",
      "tracks": ["gff3tabix_genes"]
    },
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:5000-10000",
      "tracks": ["gff3tabix_genes"]
    },
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgB:1-5000",
      "tracks": ["gff3tabix_genes"]
    }
  ],
  "layout": {
    "direction": "horizontal",
    "children": [
      { "views": [0, 1], "size": 70 },
      { "views": [2], "size": 30 }
    ]
  }
}
```

- `size` is a panel's proportion of the split, at any depth: a nested container
  sizes its children as well as taking a share of its parent.
- Size every sibling and the numbers are proportions, so `7` and `3` lay out the
  same as `70` and `30`.
- Leave one bare and they are read as percentages, the bare panel taking the
  rest: `70` beside a bare panel is 70/30, and `7` beside one is 7/93.
- Dragging the divider adjusts from there, and the position is saved with the
  session.

A fixed reference panel on the left, and a set of tabs to page through on the
right:

```json live config=test_data/volvox/config.json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:1-5000",
      "tracks": ["gff3tabix_genes"]
    },
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:1-5000",
      "tracks": ["volvox_sv_test"]
    },
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgB:1-5000",
      "tracks": ["gff3tabix_genes"]
    }
  ],
  "layout": {
    "direction": "horizontal",
    "children": [
      { "views": [0] },
      {
        "direction": "tabs",
        "children": [{ "views": [1] }, { "views": [2] }]
      }
    ]
  }
}
```

- The first child of a `tabs` node is the tab shown. Tabs can be renamed by
  double-clicking and dragged out into a split.
- A `tabs` node is the one container whose `size` does not divide space, so a
  `size` on its children has no effect, and a container nested inside it has its
  views gathered into a single tab. The session shows a notification when a spec
  does either.

## Other session formats

Besides `spec-`, `&session=` takes four formats that contain a session snapshot
rather than instructions for building one.

### &session=json-

A plain JSON snapshot, for a link written by hand. **File → Export session**
saves one in this form, and **View session JSON** in the Share dialog's settings
menu shows what goes inside `"session"`.

```text
&session=json-{"session":{"id":"xSHu7qGJN","name":"test","sessionPlugins":[{"name":"MsaView","esmUrl":"https://jbrowse.org/plugins/jbrowse-plugin-msaview/latest/dist/jbrowse-plugin-msaview.esm.js"}]}}
```

### &session=encoded-

The snapshot, compressed and base64-encoded, is the Share button's **Long link**
option. It works without the session-sharing server.

```text
https://jbrowse.org/code/jb2/main/#session=encoded-eJyNU2FzmkAQ_SvOfaaNIKDyLbFN0xlrTWRqnU4mc8ACm8BB7k6Ndfj...
```

### &session=local-

`https://host/jbrowse2/?session=local-Fjphq8kjY`. A loaded session is stored in
sessionStorage and IndexedDB and the URL bar switches to this form. The same tab
restores from sessionStorage, or from IndexedDB where another tab has saved the
session since; a new tab on the same machine restores from IndexedDB.

If the browser was refusing to store a tab's session when the tab crashed, its
last changes are lost once another tab saves that session.

Each session is recorded with the URL of its config, and **Recent sessions**
lists the ones saved with the config that is open. A link naming a session saved
with a different config opens a copy of it, so the original keeps tracks this
config does not have.

A session also opens as a copy if one of its tracks has left the config, or a
track or view cannot be loaded. A warning names what the copy is missing.

### &session=share-

`https://host/jbrowse2/#session=share-Xb3_kPq9LmZ`, from the Share button.

- Your browser encrypts the session with a random key and uploads it to the
  share service under a hash of the key, with the date and the page's address
  (its `?config=`, no session).
- The link holds the key. The recipient's browser sends the service only the
  hash and decrypts the session itself, so JBrowse administrators cannot read
  what is stored.
- A share service that names its own ids puts the id in the link before the key.
- A link from before JBrowse 5 has its key in `&password=`, and still opens.
- Behind a firewall that cannot reach the share service, pick **Long link** from
  the Share dialog's gear icon. `shareURL` in the config points at a service of
  your own.

#### Are share links reproducible

- The short link is not reproducible: each click mints a new key and uploads a
  new blob, so the same view gives a new key every time.
- "Long link" is reproducible: it contains the whole session in the link, so the
  same view and config produce the same link, and it still opens after the
  instance moves.
- The config can still break either link: a restored session names tracks by
  `trackId`, so a redeploy that regenerates `config.json` with different ids
  leaves the link unable to find them
  ([keeping trackIds stable](/docs/config_guides/deploying/#keep-trackids-stable-for-reproducible-links)).

### Loading a plugin from a URL

A snapshot's `sessionPlugins` array is the only way to name a plugin in the URL
itself. The array takes the same definitions as a config's `plugins` array and
works in all four snapshot formats. The plugin belongs to that session and is
not installed for the user.

- **`name` is required for a UMD bundle**, the `.umd.production.min.js` builds
  the plugin store publishes. The loader resolves the bundle as the global
  `JBrowsePlugin<Name>`, so a definition with only a `url` loads the script but
  does not find the global.
- **An unrecognized plugin prompts the visitor** before the session loads, since
  a plugin is JavaScript running with the page's privileges. One served from
  `https://jbrowse.org/plugins/` or listed in the
  [plugin store](https://jbrowse.org/jb2/plugin_store/) does not. A config's
  `plugins` prompt the same way when the config is cross-origin.
- **A JSON session bypasses the launcher.** A plugin's view type opened this way
  is instantiated straight from the snapshot, so anything its
  [launcher](#plugin-provided-view-types) would have resolved has to be written
  out. Build the session in the app and copy it from **View session JSON** in
  the Share dialog's settings menu.
- **These URLs get long.** Put the session
  [in the fragment](#query-string-or-hash-fragment), and `config=` with it,
  since a fragment containing `=` makes JBrowse ignore the query string.

For everyone opening a config to have the plugin, put it in that config's
`plugins` array.

## See also

- [](/docs/automating)
- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/config_guides/default_session)
- [](/docs/developer_guides/extension_points)
