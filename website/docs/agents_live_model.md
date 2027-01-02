---
title: Driving the live JBrowse session
sidebar_label: Live model guide
description:
  The working reference for code that runs against a live JBrowse session, from
  Desktop's run_javascript MCP tool or a browser agent on JBrowse Web
---

Desktop's `run_javascript` MCP tool runs an async JavaScript function body
inside the app's renderer and serializes what you `return`. A browser agent on
JBrowse Web runs the same code in the page, where the value is the last
expression. Both reach the app through `jb`, the same object on both hosts:

- `jb.session`, the live MST session model: views, tracks, assemblies, dialogs
- `jb.rootModel`, its parent: the jbrowse config, menus, the session itself
- `jb.pluginManager`, the plugin registry: track, view and adapter types,
  extension points
- the helpers below; `jb.help` restates them in one string, and `jb.docs(topic)`
  returns one section of it (`jb.docs()` lists the topics)

Beside `jb`, a Desktop call also gets `signal`, an `AbortSignal` that fires when
`timeoutMs` expires or the client cancels the call; check it in long loops.
`jb`'s own waits and reads stop on it. Both hosts have `window`, the real DOM.

## The helper library

`jb` holds handles on the live tree plus the helpers the tree lacks: building
views from a spec, reading features on the data worker, waiting for drawing, and
measuring the DOM. Everything else is the model's own getters and actions, named
below.

Orientation and building:

- `jb.sessionSummary()` lists: views, tracks (display type, render phase),
  assemblies, visible regions, `drawer` and `dialog`.
- `jb.loadSessionSpec(spec, settleMs?)` builds views from a spec
  (`docs topic:"session-spec"`), settles (default 30000) and returns the settle
  plus the summary. It **replaces the session**: a session you held is dead
  afterwards, and `jb.session` is the live one.
- `jb.addView(spec, settleMs?)` opens one entry of a spec's `views` beside what
  is open; an unknown key or an `id` already open throws. Returns `{ viewId }`
  plus the settle.
- The session is a model: edit it with its actions on `jb.session`, such as
  `setName(name)` and `closeView(view.id)`, the view's own close button, which
  also removes the tab or cell it empties; build with `jb.addView` and
  `jb.loadSessionSpec`.
- `jb.rootModel.setSession(saved)` and `jb.rootModel.history.undo()` put a
  session back (The model, oriented).
- `jb.fitToWindow(settleMs?)` shrinks what is open until it fits the window.
- `jb.addTrack({ location, index?, assembly?, name? })` adds an absolute local
  path or a URL (relative refused), or a list of bigWigs stacked into one track,
  to the session's tracks, inferring the format, and answers
  `{ trackId, trackType, assembly, adapterType }`. It shows nothing:
  `view.launchTrack(trackId)` does. A key it does not take throws.
- `track.applyDisplaySettings(settings)` styles `activeDisplay` in place and
  returns `{ applied, unapplied, failed }`; read the report, since an unapplied
  key is not an error.
- `jb.describeSlots(confNode)` lists every slot the node's schema defines, one
  line each: its type, an object slot's members, a list's entry type:
  `jb.describeSlots(view.getTrack('x').activeDisplay.configuration)`.
  `jb.describeSlots(confNode, 'rows')` or `(confNode, 'rows.sort')` describes
  one slot: its description, default and members.

The model routes:

- `jb.session.views` holds the open views:
  `jb.session.views.find(v => v.id === viewId)`; a synteny view's rows are
  `view.views`.
- `jb.session.trackCatalog` is every track the session can show, connection and
  sequence tracks included, as
  `{ trackId, name, type, assemblyNames, category, description }`. A hub's
  catalog runs to thousands of rows, so filter it in code and return the ids:
  `jb.session.trackCatalog.filter(t => …).map(t => t.trackId)`.
- `await view.launchTrack(trackId, { settings })` shows a catalog track in a
  linear view, or restyles a shown one. A track on none of the view's
  assemblies, and a settings key that did not land, reach the settle's
  `notifications`. On a synteny view,
  `view.launchTrack(trackId, { level: i, settings })` puts it on band `i`, and
  refuses a two-assembly track not between its rows.
- `view.getTrack(trackId)` is a linear view's shown track, or `undefined`.
- `view.visibleRegions` is the visible region in whole bases
  (`{ assemblyName, refName, start, end }`); it throws until the view has a
  width, so `await jb.waitReady()` after opening a view.
- `const { name, views, actions } = jb.mst.getMembers(node)` names a node's
  type, getters and **actions**, which `Object.keys` misses;
  `jb.mst.getSnapshot(node)` is its state.

Reading:

- `jb.getFeatures({ trackId, loc?, assembly?, viewId?, regions?, byteLimit? })`
  is the track's data as live Feature objects, over the visible region by
  default. It runs `renameRegionsIfNeeded`, so a file that spells "ctgA" as
  "contigA" still returns features. It takes one object: a key it does not take
  throws, as do `loc` and `regions` together, a bare trackId, and arguments
  after the object. Over the visible region, when more than one open view could
  answer, it throws naming them: pass `viewId`. See
  [Reading data directly](#reading-data-directly-fast-path).
- `jb.waitReady(timeoutMs?)` resolves when views and tracks finish loading and
  drawing (default 30000, at least 1.2 seconds). It never throws on the timeout:
  `settled` is `true` when rendering held still, and `false` with a `note` when
  the timeout came first. Every helper that settles returns these fields. Beside
  `settled` it returns `notifications` (toasts raised during it or still up),
  `notReady` (views failed or `initializing`, tracks settled without drawing
  (`phase`), and `notices` of config drawn around, a file from another build or
  a view's failed step), `fit` (what a screenshot does not show: views past the
  window, rows scrolled inside a track, content left out, each with a `do`),
  `drawer` and `dialog`. Check this report, since these fields raise no toast.

The foundations:

- `jb.require(name)` is the module registry plugins link against, by the same
  names (`'@jbrowse/core/util'`, `'react'`); a browser needs
  `await jb.ensureRequire()` once first, and says so when it is missing.
- `jb.mst` and `jb.mobx` are the whole mobx-state-tree and mobx APIs.
- `jb.readConfObject(conf, 'slot')` and `jb.getConf(model, 'slot')` read config
  slots, which are not plain properties.

## What a call returns

State persists between calls in one app run: stash helpers on `globalThis`. The
`open` tool and `jb.loadSessionSpec` replace the session, so read `jb.session`
per call and never cache it. `open` from the start screen loads a new page,
emptying `globalThis`.

On Desktop, `value` is your return as JSON: a model node as its snapshot, a
`Map` as an array of its `[key, value]` entries, a `Set` or typed array as an
array, an `Error` as its `name` and `message`. Besides `value`, a call returns:

- `logs`, the console output in order. Print intermediate state instead of
  returning it.
- `notifications`, toasts the session raised since the previous call, each with
  its `level`, each reported once.
- `pageErrors`, the throws that got no toast and appear nowhere else: an
  uncaught exception, an unawaited rejection, a mobx reaction that died. A
  settle inside your code (`jb.waitReady` and the helpers that settle) lists
  them too, and an answer carries each one once, even when a settle read it
  first.
- `notReady`, from a settle the server runs after your code returns: tracks that
  did not draw and views that failed, so a `navToLocString` or
  `applyDisplaySettings` that left a blank track reports it without a
  `jb.waitReady` of your own.
- a thrown error as its message plus `at code line L, column C`, counted in your
  code, followed by the notifications and page errors raised before it. A
  compile error has no line; look for an unbalanced bracket or an `await` in a
  non-async callback.
- a call that outlives `timeoutMs` (default 120 s) returns an error and the logs
  so far; the code keeps running with `signal` aborted, and a `jb` wait or read
  it is in throws `CallEndedError`. For a long job, park the promise:

```js
// call 1
globalThis.job = (async () => {
  /* minutes of work */
})()
return 'started'
// call 2 (later): await globalThis.job
```

## Waiting on the app

- Model mutations render asynchronously: `await jb.waitReady(30000)` after
  navigating or adding tracks, before reading render state or capturing.
  `jb.mobx.when(() => predicate)` awaits any observable condition.
- To prove a track drew, pair an empty `notReady` with a `jb.getFeatures` count
  over the visible region. Do not look for pixels: displays render into
  offscreen canvases, so the page's `<canvas>` elements measure 0x0.
- A freshly created view throws "width undefined" from its region getters,
  `view.visibleRegions` among them, until it mounts and navigates;
  `await jb.waitReady()` waits for both.
- Long synchronous loops block the UI thread; chunk big work with
  `await new Promise(r => setTimeout(r))`.
- Screenshot when the change is visual and whenever the settle reports
  `notReady`; for show, hide, reorder, navigate and fit, the settle plus
  `jb.sessionSummary()` verifies. Read any image you take.
- When the settle reports `fit`, fit first (`jb.fitToWindow()`), then summarize
  (`heightMode: 'fit'`, collapse a track). `screenshot` takes `fullPage: true`
  as the last resort: it shows a view below the window, never rows scrolled
  inside a track. It also takes a `selector`
  (`[data-testid="view-container-<view.id>"]`) or a measured `rect`.

## Deep dives

The sections below go deeper; read one when a task needs more than the reference
above.

## The model, oriented

```js
// what is open
jb.session.views.map(v => ({ id: v.id, type: v.type }))
// one view, by the id jb.sessionSummary() names
const view = jb.session.views.find(v => v.id === viewId)

// a LinearGenomeView (check v.type — other view types differ)
view.visibleLocStrings // getter: what region is on screen
view.visibleRegions // the same as { assemblyName, refName, start, end }
view.assemblyNames
view.navToLocString('BRCA1') // async; a gene name goes through text search and
// SHOWS the track whose index answered — 4th arg { showHitTrack: false } stops that;
// a name hitting several places resolves false without moving, and the settle's
// dialog.searchPicker lists the places
view.navToLocString('BRCA1 TP53 chr13:1-1000') // names and locstrings, side by
// side; a name that misses or hits several places is skipped and named in a
// warning, unless the whole text, searched as one phrase, finds something
await view.launchTrack('mytrack', {
  settings: { height: 300, compactness: 'compact' },
})
view.hideTrack('mytrack') // a synteny view's band i takes { level: i }
// a shown track's live display model (getters are rich) — find by trackId,
// view.tracks is every shown track; activeDisplay is the one being drawn
const display = view.getTrack('mytrack').activeDisplay
// open the feature-details panel on a feature you read, as a click would
// (feature, alignments, variant and multi-way synteny displays)
display.selectFeature(feature)
// the same track drawn by another of its display types, shown or not; a type
// this view cannot draw is refused, naming `compatibleDisplays`, the ones it can
await view.launchTrack('mytrack', {
  settings: { type: 'LinearVariantDisplay' },
})
```

`jb.rootModel.setSession(saved)` puts a session back, `saved` being an earlier
`jb.mst.getSnapshot(jb.session)`. It rebuilds every view, so re-read any view or
track you hold; config edits, such as a track deleted in Desktop's admin mode,
stay. `jb.rootModel.history.undo()` instead undoes recent edits in place: edits
within 300 ms of each other are one step, a session replace (this one or a spec
load) clears the history, and `history.canUndo` says whether there is a step.

- Reads are plain property or getter access; **mutations only through actions**
  (`view.setWidth(800)` works, `view.width = 800` throws).
- Snapshots (`jb.mst.getSnapshot(node)`) omit computed getters, so read getters
  off the live node.
- A misspelled key on a spec's track entry, one that is neither a config slot
  nor something the display has, opens the track without that setting and raises
  an error notification naming the key, which the settle carries.
- A spec `layout` indexes the spec's `views` array.
- An action's signature is in `docs topic:"model:<Name>"` `section:"Actions"`,
  `<Name>` being the `name` `jb.mst.getMembers(node)` returns; a display's
  actions cover what no slot does. Config slots are in
  `docs topic:"config:BamAdapter"` and every type name in `docs topic:"types"`.
  For one member, pass its name as the `section`: `section:"setColor"` returns
  that line alone, where a getter or action list can be 48 KB.
- A track too tall for the window needs a height strategy, not `compactness`: a
  display may take `heightMode` `fit` or `grow`, and `compact` only shrinks each
  feature. `describeSlots` lists both.
- The `drawer` in `jb.sessionSummary()` is the widget panel, and it reports the
  width that panel takes off every view; `jb.session.hideAllWidgets()` closes
  it. `jb.session.trackCatalog` covers connection and hub tracks as well as the
  session's own, where `jb.session.tracks` holds the session's and the config's.
- The catalog is plain JSON: `jb.session.tracks` and
  `jb.rootModel.jbrowse.tracks` hold plain objects, so read `t.adapter` or
  `JSON.stringify(t)` directly; `jb.mst.getSnapshot(t)` throws that it is no MST
  node. A shown track's `configuration` is a live node, read with
  `jb.readConfObject`.

## Changing a display's plot

A display's grammar settings are its plot: `display.plot` lists them by slot
name, and `display.plotKeys` names the ones that display's config declares a
plot setting. The common ones are `facet`, `encoding`, `rows` and `filter`, an
alignments display adds `unit` (`read` or `chain`), and a mark display adds
`marks` and `transform`. A change is a copy edited and handed back:

1. `structuredClone(display.plot)`, edited as any object.
2. `display.plotProblems(draft)` throws what a config file would be refused for
   and lists what the display cannot draw.
3. `track.applyDisplaySettings(draft)`, the one write for every display setting.

The draft patches the plot: a setting left out stays, and `null` resets one.

- An object binding a field (`encoding.color`, `rows.color`,
  `pileup.bases.encoding.color`, `sort`, a mark's encodings) is replaced whole.
- `facet` takes the members written. A new `field` clears the members naming its
  old values (`sort`, `hidden`, `coverageOnly`) that the write does not state.
- `rows` takes the members written, as below. So does any other object
  (`encoding`, `encoding.y`, a band), and a `null` member resets that member.
- A string is the one-value form, the facet's field or the color's field, and an
  object spells the rest out: `facet: { field, sort }` orders the sections, and
  `encoding.color: { field, scale: { domain, range } }` assigns the `range`
  colors to the `domain` values in order.
- A field is a feature attribute, a dotted path such as `INFO.SVTYPE`, or
  `strand`; an alignments track's facet field is a read dimension
  (`pairOrientation`, `mapq`, ...) or a tag (`tags.HP`).
- `filter` is a list of tests such as `{ field: 'mapq', gte: 20 }`, written
  whole. On an alignments display an entry replaces the defaults for its field
  (unmapped, QC-failed and duplicate reads out) and the other defaults stay.
  Feature, variant and mark displays also take `jexl:` expressions,
  `["jexl:feature.type == 'gene'"]`.

A row display's `rows` (variant, wiggle, MAF, the mark family) is one object
written member by member, `null` resetting one:

- `field`: what one row is; on the variant display `'sample'` or `'haplotype'`,
  a row per phased haplotype named `'<sample> HP1'`, `'<sample> HP2'`
- `step` (variant, mark family): the row height in px, or `'fit'`
- `sort`: the row names that lead, in order
- `labels`: `{ row: text }`
- `colors`: `{ row: css }`, pinned over `color`
- `color`: the rows colored by an attribute, `'population'` or
  `{ field, scale }`
- `annotations`: attributes drawn as color columns beside the labels, each a
  field or `{ field, scale }`
- `subtitle`: the attribute written after each label in smaller text
- `axis`: `{ tree, branchLength, labels, width, grid }` (no `grid` on MAF), what
  the sidebar draws
- `tree`: newick, or `{ newick, provenance }`
- `kept`: the row names shown; `[]` shows every row, a list naming none shows
  none
- `filter`: predicates over row attributes, ANDed,
  `[{ field: 'population', oneOf: ['EUR', 'AFR'] }]`; the attribute is a
  samplesTsv column, a subtrack's field such as `group` on wiggle, or `group` on
  the mark family; a row's name goes in `kept`
- `hidden`: the row names hidden, whatever `kept` and `filter` say; on MAF a
  species that `hidden`, `filter` or `kept` drops leaves the coverage and
  conservation numbers too
- `groups` (mark family): `[{ match, group }]`, deriving the `group` attribute
- `sites` (variant): `[{ field, locus }]`, each sample's genotype at a record as
  a row attribute

A sample's name in `sort`, `labels`, `colors`, `tree`, `kept` or `hidden` stands
for its haplotype rows, a sample's label showing on them as `'Mother HP1'`.
`sort`, `labels`, `colors`, `tree`, `kept` and `hidden` are keyed: a write
changing `field` clears those it does not state, and the rest stay. A switch
between `'sample'` and `'haplotype'` clears nothing, nor does one on wiggle. A
multi-way display's rows are its lanes, named by assembly.
`jb.describeSlots(conf, 'rows')` lists the members a display takes.

Clustering runs once, with no dialog, and writes `rows.tree` and `rows.sort`:

- On a track entry, set `clusterRegion` to the region to compare the rows over,
  or `runClustering: true` for the region in view.
- On an open track, call `activeDisplay.setClusterRegion(loc)` or
  `activeDisplay.setRunClustering(true)`.
- For a method JBrowse lacks, read the data with `jb.getFeatures`, compute the
  order or tree, and write it to `rows.sort` or `rows.tree`. With a tree, write
  `sort: null` too, since an order that splits its clades hides it.

"Advanced → Edit plot..." in the track menu shows a display's plot as text.

The `LinearMarkDisplay` on any feature, alignments, variant or quantitative
track draws a plot specified as in ggplot2: `marks` (layers, each a `mark` with
an `encoding` over feature fields and its `transform` steps), `transform`,
`facet`, `rows` and `encoding.y`, all in its `plot`. The same plot applied to
another track's mark display draws the same thing there. The docs topic `plots`
is the whole vocabulary, with the ggplot2 and Vega-Lite name for each idea.

## The helpers in detail

- A track's `phase` in `notReady` is `tooLarge`, `error`, `renderError`,
  `loading`, or `canceled` for a load the user stopped, which
  `track.activeDisplay.reload()` retries. A view's is `initializing`,
  `launching` or `loading`, each with a `reason`.
- `applyDisplaySettings` returns `{ applied, unapplied, failed }`: `failed` is a
  key the display declares and could not set (a wrongly typed value included).
  `unapplied` holds `{ key, reason }`: `no-slot` for a key no slot covers,
  misspellings included, with `owners` naming the object slot it belongs in when
  one does (`step` → `rows.step`); `setter-only` for one the display takes
  through a `set<Key>` action, which you call yourself; `display-prop` for a
  property of the display, which a first show or a display switch takes from
  settings; and `display-type` for `type`, which `applyDisplaySettings` never
  switches, while `view.launchTrack(trackId, { settings: { type } })` does.
- An assembly alias resolves with
  `jb.session.assemblyManager.getCanonicalAssemblyName(name)`.
- `takeLaunchSettingsReport(settings)` from
  `jb.require('@jbrowse/core/util/tracks')` answers
  `{ applied, unapplied, failed, skipped }` for the settings object you passed
  to `launchTrack`, `skipped` naming keys a failed display switch never reached.
- `view.getTrack` resolves an alias trackId. A synteny band's tracks are
  `view.trackContainers[i].tracks`, band `i` drawn between rows `i` and `i + 1`.
- `jb.mst.getMembers(node)` throws on a value that is not a model node; take
  `name`, `views` and `actions` from it, since its `properties` are type
  objects.
- `jb.addView` goes through the same launcher a spec uses, a ProteinView's
  `connectedView` shorthand included.
- `settleMs: 0` skips the settle in `jb.addView` and `jb.loadSessionSpec`, for
  several changes followed by one `jb.waitReady`.
- `jb.fitToWindow` shrinks every display, synteny band and dotplot in proportion
  to its headroom.
- Nested synteny and breakpoint rows count as open views for `jb.getFeatures`,
  so they are among the candidates it names; a container's `viewId` covers its
  rows when the container itself cannot answer.

```js
// make every shown track compact
for (const t of jb.session.views.flatMap(v => v.tracks ?? [])) {
  t.applyDisplaySettings({ compactness: 'compact' })
}
return jb.waitReady(30000)
```

`jb.session.layoutViews(spec)` arranges the views already open into panels
without replacing the session: the same tree as a spec `layout` (a leaf has
`views`, a container `children` and a `direction`), with a leaf naming view ids
from `jb.sessionSummary()` or indexes into `jb.session.views`. It applies the
stated order and returns the ids it seated; the lower-level
`jb.session.applyLayoutSpec` arranges the panels but leaves each tab's views in
their old order. `viewIds` is not a key; a node with one throws.

## Reading data directly (fast path)

`jb.getFeatures` asks the same worker the track's display uses, so a shown
track's parsed index is reused, and the features come back as Feature objects.
Reduce and filter in place and return only what you need:

```js
// visible region by default; pass loc for an arbitrary region
const feats = await jb.getFeatures({
  trackId: 'volvox_test_vcf',
  loc: 'ctgA:1-50,000',
})
// Feature API: f.get('start'), f.get('name'), f.get('type'), f.toJSON()
return {
  n: feats.length,
  byType: Object.groupBy(feats, f => f.get('type') ?? 'unknown'),
}
```

- `loc` is one place: a locstring, or a region object
  (`{ refName, start, end }`, what `view.visibleRegions` holds). Several places
  go in `regions`.
- A locstring counts as a person writes it, 1-based and inclusive
  (`'ctgA:1-100'`); a region object, `view.visibleRegions` and a feature's
  `get('start')` and `get('end')` are 0-based half-open, so that locstring is
  `{ refName: 'ctgA', start: 0, end: 100 }`.
- `assembly` is for a track that names none, or picks one of a track's several,
  as does a locstring's prefix (`'{hg38}chr1:1-100'`) or a region object's
  `assemblyName`. A wrong one, two that disagree, or a visible region from a
  view on another assembly, throws rather than reading the wrong coordinates. So
  does a location that starts past the end of its sequence.
- A region over the byte gate throws `region too large for jb.getFeatures`,
  naming the estimate and the limit, rather than returning a partial result.
  Narrow the region, or pass `byteLimit` for a read you mean to be that big.
- A base-level quantitative track is one feature per base, so a 160 kb window is
  about 160k of them. Reduce with a loop, never `Math.max(...scores)`, which
  blows the call stack on an array that size.
- The reference sequence is a track too: `jb.session.trackCatalog` lists each
  assembly's as a `ReferenceSequenceTrack`, and `jb.getFeatures` on its trackId
  returns one feature per region whose `seq` holds the bases.
- An alignments track's consensus is
  `await activeDisplay.fetchConsensus({ regions, minDepth, callFract, hetFract, includeInsertions, excludeSecondary })`,
  every option optional and an unknown one an error. It answers
  `{ fasta, vcf, records, variantCount }` as the Consensus sequence dialog
  computes them, with the dialog's default settings rather than any you saved in
  it, over the visible regions by default and up to 500 kb. A region object
  without `assemblyName` takes the view's. `hetFract` turns on IUPAC ambiguity
  codes.
- Never `return` thousands of raw features: aggregate, slice, or put them on
  screen as a track.

A feature's label is whatever `name` it has, else its `id`, and which one
depends on the file: the hosted RefSeq GFF names a gene by `ID` and `gene_id`
and has no `Name`, so `f.get('name')` is `null` there and `f.get('id')` is the
symbol. `Object.keys(f.toJSON())` lists what one feature has before you filter
on a field.

For a read of your own, `jb.require('@jbrowse/core/util')` has `parseLocString`,
`renameRegionsIfNeeded` and the `getRpcSessionId` an `rpcManager.call` needs;
pass an `AbortController`'s `signal` in the args to cancel it.

**To find out what a remote file holds before adding it as a track, build its
adapter and ask.** The adapter cache is a registry module, and `getAdapter` is
async and returns `{ dataAdapter }`. `getRefNames()` is on every feature
adapter; `getHeader()` returns the header for formats with one (BAM, CRAM, VCF,
BED, GFF3) and `null` for a bigWig:

```js
const { getAdapter } = jb.require(
  '@jbrowse/core/data_adapters/dataAdapterCache',
)
const { dataAdapter } = await getAdapter(jb.pluginManager, 'probe', {
  type: 'BigWigAdapter',
  bigWigLocation: { uri: url, locationType: 'UriLocation' },
})
return {
  refNames: (await dataAdapter.getRefNames()).slice(0, 5),
  header: await dataAdapter.getHeader(),
}
```

The probe's adapter runs on the main thread under the `sessionId` you gave it,
until the page closes: fine for a header, not for features. `jb.getFeatures`
avoids two mistakes that raw adapter code makes and that raise no error:

- It renames canonical refNames to the file's spelling with core's
  `renameRegionsIfNeeded`; "ctgA" against a file saying "contigA" matches
  nothing and reads as "no data here".
- It reads on the worker the track's display uses, so the index that display
  parsed is reused. A main-thread adapter for the same file is a second copy.

**Saving.** Desktop writes the session to its `.jbrowse` file about a second
after every change; `jb.rootModel.flushSession()` forces it. Web has no save
from `jb`: the spec you loaded is the record.

## Plugin views

A view a plugin registers is documented by its plugin, not by `docs`. Two that
the hosted configs load, `ProteinView` (jbrowse-plugin-protein3d) and `MsaView`
(jbrowse-plugin-msaview), publish what their launch resolved as plain data; read
it before trusting a screenshot of either:

- `view.report` is JSON: `loading`, `error` (the view cannot draw at all),
  `notices`, and what the launch chose. A ProteinView names each structure's
  source, transcript and `mapping` (chains, identity, coverage, and
  `lowSimilarity`, the verdict behind its warning chip); an MsaView names the
  alignment's `source`, `rows`, `columns`, `queryRow` and genome `connection`.
- `notices` are steps that failed and left the view working: a superposition, a
  recolor, a domain fetch. `jb.waitReady` lists them under `notReady`, beside a
  view still loading as `phase: 'loading'`.
- A ProteinView structure's `locateResidues(target)` returns each residue in
  every numbering (author, transcript, 0-based position) with its codon on the
  genome. `locateGenomeRegion({ refName, start, end })`, 0-based half-open, goes
  the other way, and `view.locateGenomeRegion(region)` asks every structure.
  Both are undefined while the structure loads.
- `view.applyFigure(change)` sets a ProteinView's `camera`, `marks`,
  `distances`, `surface`, `silhouettes` and `occlusion`, refusing a change that
  does not read whole, and `view.currentCamera()` reads the camera back.
- `await view.launchSpec()` returns `{ spec, lost }`: the short session spec
  that reopens a ProteinView as it stands, for a `session=spec-` link, and a
  line in `lost` for anything that spec cannot carry. Share it instead of the
  snapshot, which spells out the transcript feature.

On a config whose assembly indexes gene names, such as the hosted hg38, a gene
and a variant are the whole launch:

```js
const { viewId, notReady } = await jb.addView(
  {
    type: 'ProteinView',
    gene: 'TP53',
    pdbId: '1TUP',
    variant: 'chr17:7674220 C>T',
  },
  60000,
)
const view = jb.session.views.find(v => v.id === viewId)
return {
  notReady,
  mapping: view.report.structures[0].mapping,
  r248: view.structures[0].locateResidues({
    residues: { start: 248, end: 248 },
  }),
}
```

The launch opens a genome view on the gene beside the structure, highlights the
base labelled `R248Q` and selects residue 248. `residues` is author numbering,
the way a paper cites a site; `transcriptResidues` counts on the transcript's
translation. The plugins' pages are the reference:
[reading a ProteinView](https://github.com/GMOD/jbrowse-plugin-protein3d/blob/main/docs/launching.md#reading-the-result),
its
[launch parameters](https://github.com/GMOD/jbrowse-plugin-protein3d/blob/main/docs/launching.md#parameters)
and
[figure properties](https://github.com/GMOD/jbrowse-plugin-protein3d/blob/main/docs/sessions.md),
and
[reading an MsaView](https://github.com/GMOD/jbrowse-plugin-msaview/blob/main/docs/launching.md#reading-the-result).

**An action's argument shape, for a plugin view whose docs leave it out:** take
the type from `jb.pluginManager.getViewElements().map(v => v.name)`, open a
throwaway view with `const probe = await jb.session.launchView(type, {})`, call
the action with `{}` so the model materializes its defaults, read what it
created with `jb.mst.getSnapshot(probe)`, and remove it with
`jb.session.closeView(probe.id)`. `launchView` loads a plugin's lazily
registered view type first and runs no launcher, so it needs no data;
`jb.session.addView` throws on a lazy type.

## Showing something you derived

A track built from values you just computed does not need a file.
`FromConfigAdapter` holds the features in the track's own config, so the derived
track is part of the session and survives a save and reopen.

```js
jb.session.addSessionTrackConf({
  type: 'QuantitativeTrack', // FeatureTrack for non-numeric features
  trackId: 'nutlin-log2',
  name: 'log2(nutlin / DMSO)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'FromConfigAdapter',
    features: bins.map((score, i) => ({
      uniqueId: 'bin' + i,
      refName: 'chr6', // the assembly's canonical spelling
      start: start + i * BIN,
      end: start + (i + 1) * BIN,
      score,
    })),
  },
})
await jb.session.views[0].launchTrack('nutlin-log2')
return jb.waitReady(60000)
```

- `addSessionTrackConf` is the destination for a track you stood up on the
  user's behalf; `jb.rootModel.jbrowse.tracks` is the site's catalog.
- **Recomputed the values? Delete, then re-add.** `addSessionTrackConf` refuses
  a known trackId whose content differs (the same content is idempotent); where
  the site's catalog holds that trackId, pick another. The adapter cache is
  keyed on the features themselves, so the re-added track reads the new array.
  Leave `adapterId` unset: a hand-set one replaces that key, and the same id
  with new features keeps returning the first array.
- **Plan for a few thousand features, not more.** The array is part of the track
  config, so it is held in memory, written into the session snapshot, and
  re-serialized by every autosave. Above that, run the tool that does the job
  (`bigwigCompare`, `bedGraphToBigWig`, deeptools), write a real indexed file
  and load that with `jb.addTrack`, then show it with `view.launchTrack`.

```js
const old = jb.session.sessionTracks.find(t => t.trackId === 'nutlin-log2')
if (old) {
  jb.session.deleteTrackConf(old)
}
jb.session.addSessionTrackConf(conf)
await jb.session.views[0].launchTrack('nutlin-log2')
```

## Files and programs

`run_javascript` drives the JBrowse model. Run programs, write files and fetch
from hosts that refuse a browser with your own tools, under the permissions your
client gives you, never through `window.require`:

- **A pipeline step** (samtools, an aligner, a script) runs in your shell, and
  its output file loads with `jb.addTrack`.
- **Data out of JBrowse** comes back as the value you `return` (features, a
  table, an SVG), and your file tools write it to disk.
- **A `fetch` from the app** has a browser Origin and obeys CORS, and some hosts
  refuse it (NCBI's acc.cgi returns 403; eutils does not). Fetch those with your
  own tools, then load the file.

## What changed since v4

- One `LinearAlignmentsDisplay` draws pileup, coverage, per-read arcs and read
  cloud as its bands (`readConnections: { show: true }`); `LinearPileupDisplay`,
  `LinearSNPCoverageDisplay`, `LinearReadArcsDisplay` and
  `LinearReadCloudDisplay` are aliases of it, not types to `replaceDisplay` to.
- A view's launch keys go directly on the view object in a spec or a snapshot;
  the v4 `init: { ... }` nesting is unwrapped with a warning.
- Synteny and dotplot rows each take `loc` and `regions`, in a spec's views,
  loaded by `jb.loadSessionSpec` or opened by `jb.addView`, so an axis is
  navigated declaratively.

## In a browser

JBrowse Web publishes `window.jb` beside `window.JBrowseSession` and
`window.JBrowseRootModel`. The differences from Desktop:

- **No Node, so no local files.** `jb.addTrack` takes a URL and refuses a local
  path rather than adding a track that cannot read.
- **The data host has to allow the request.** A tab is subject to CORS where an
  Electron app is not, so a file that loads in Desktop may be unreachable from a
  page.
- **A read runs on the thread that draws**, so the page stops repainting while a
  large `jb.getFeatures` runs. Aggregate in code and return the answer.
- **`jb.require` needs `await jb.ensureRequire()` first**, once; it then serves
  every package the app bundles.
- **`jb.loadSessionSpec` also rewrites the URL** and stores a new session, and
  the one it replaced is not recoverable from the page. Prefer adding to the
  open session where that will do.
- **Only `jb` and `window` are in scope**, which is why every example here reads
  through `jb`. Nothing wraps the snippet, so there are no `logs`, no code line
  numbers and no `signal`. A settle result (`jb.waitReady` and the helpers that
  settle) carries `notifications`, `notReady` and `pageErrors`, each page error
  with `count` and `ageMs`, how long ago it last fired; one older than your call
  predates it. A settle you do not read still consumes them, so read every one.

The Claude in Chrome extension changes the calling convention:

- **The value is the last expression.** End the snippet with the value, or wrap
  the body in `(async () => { ... })()`.
- **One evaluation has a fixed time budget**, about 45 seconds, and the code
  keeps running when it expires. `jb.loadSessionSpec` settles the new session
  before it returns, which on a cold hosted config can outlive the budget. Call
  it alone, and read `jb.sessionSummary()` on the next call.
- **A string comes back cut at 1,000 characters**, ending `[TRUNCATED]`, and a
  `JSON.stringify` of the whole answer is one string. Return a few short fields,
  or read a long text in parts over several calls (`text.slice(0, 1000)`, then
  `text.slice(1000, 2000)`); `jb.docs(topic)` serves the help a section at a
  time, each under that limit. Nested objects are also cut off past a few
  levels.
- **Some values are replaced whole.** A result that reads like code or a query
  string (runs of `=`, `&` and `?`, URLs with queries) comes back as
  `[BLOCKED: Cookie/query string data]`, so return only the fields you need.
  Minified function source is the usual case: never return `String(fn)` to learn
  an action's arguments, since `jb.mst.getMembers(node).actions` names them and
  the model pages of the docs site give their signatures. A string made of one
  long run of letters and digits, a type name such as `LinearAlignmentsDisplay`
  included, can come back `[BLOCKED: Base64 encoded data]`; test such a value in
  code (`t.type === 'LinearAlignmentsDisplay'`) rather than returning it alone.
- **Its screenshot captures whatever is on screen, with no wait for rendering.**
  Call `jb.waitReady()` first, then screenshot, and read `notReady` from the
  settle result.
- **Wait for the page.** The app assigns `window.jb` after its first render, so
  poll for it after navigating.
