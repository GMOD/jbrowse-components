---
title: Screenshot a live view (@jbrowse/capture)
description:
  Drive a live JBrowse 2 instance with Puppeteer and screenshot it once it has
  actually finished rendering
---

<!-- DO NOT EDIT: generated from products/jbrowse-capture/README.md;
edit the README, then run `pnpm autogen` -->

Drive a live JBrowse 2 instance with Puppeteer and screenshot it **once it has
actually finished rendering**.

:::note
Works only on JBrowse v5 or later instances.
:::

```bash
npx @jbrowse/capture@next --genome hg38 --loc BRCA1 \
  --track hg38-ncbiRefSeqCurated --track hg38-phyloP100way -o brca1.png
```

`--genome` names an assembly on
[genomes.jbrowse.org](https://genomes.jbrowse.org), which hosts a ready-made
JBrowse config per UCSC and GenArk genome, and `--loc` takes a gene name because
those configs ship a text index. `--track` takes a trackId, the id without its
assembly prefix (`clinvarMain`) or the track's display name; capture checks each
one and the assembly against the config before launching a browser, and a miss
fails at once with suggestions.

The command line is the one
[jb2export](https://jbrowse.org/jb2/docs/jbrowse-img) and JBrowse Desktop read,
from [@jbrowse/launch-args](https://www.npmjs.com/package/@jbrowse/launch-args):

```bash
npx @jbrowse/capture@next --genome hg38 --loc EGFR \
  --track ncbiRefSeqCurated height:200 --view axis.grid=false -o egfr.png
```

- **After a `--track`:** jb2export's track modifiers (`height:200`,
  `color:strand`, `sort:base`), a whole setting as `path=value`, or a JSON
  object. Capture checks them and passes them on in the session spec, where the
  page applies them as it opens the track.
- **`--view`:** view settings by their session-spec names, as `path=value` or
  JSON.
- **Settings go in a session spec**: with any present, the URL opens the same
  view through `session=spec-…` instead of the `assembly`/`loc`/`tracks`
  parameters.
- **No data files:** capture opens what a config lists, and has no way to serve
  a file on disk to its browser, so a bare `reads.bam` or a `--bam` fails naming
  jb2export and Desktop.

## For an AI agent

There are two routes: the command line for one picture, and the library for a
view the agent looks at and changes in turn.

**One picture:** add `--json`. Stdout is then one object, with the image path,
the URL, what did not settle, and `session`, which is what `jb.sessionSummary()`
answered before the screenshot:

```json
{
  "ok": true,
  "out": "brca1.png",
  "url": "https://jbrowse.org/code/jb2/…",
  "session": {
    "views": [
      {
        "type": "LinearGenomeView",
        "visibleRegion": "chr17:43,019,059..43,195,504",
        "tracks": [
          {
            "trackId": "hg38-ncbiRefSeqCurated",
            "display": "LinearBasicDisplay",
            "height": 100
          }
        ]
      }
    ]
  },
  "pending": [],
  "tooLarge": [],
  "unsettled": [],
  "notices": []
}
```

- Read `session` before the image. `visibleRegion` says where a gene name
  landed, and a track with a problem lists its `phase`, `error` or `notices`.
- Still read the image. A region with no features settles cleanly and draws an
  empty track.
- A run that fails prints `ok: false` and its `error`, and exits 1.
- `batch --json` prints an array with one such object per image, in manifest
  order. Progress goes to stderr.

**Look, change, look again:** `openJBrowse` keeps the page open, and the page
publishes `window.jb`. That is the same helper library JBrowse Desktop's MCP
`run_javascript` and Claude in Chrome use, so
[its reference](https://jbrowse.org/jb2/docs/agents_live_model/) and
[recipes](https://jbrowse.org/jb2/docs/agents_recipes/) apply as written:

```js
import { openJBrowse, waitForAppSettled } from '@jbrowse/capture'

const { browser, page } = await openJBrowse({
  genome: 'hg38',
  loc: 'BRCA1',
  tracks: ['hg38-ncbiRefSeqCurated'],
})
// the data behind the picture, over the visible region
const genes = await page.evaluate(
  async () =>
    (await jb.getFeatures({ trackId: 'hg38-ncbiRefSeqCurated' })).length,
)
// { applied, unapplied, failed }: an unapplied key is not an error
const report = await page.evaluate(() =>
  jb.session.views[0]
    .getTrack('hg38-ncbiRefSeqCurated')
    .applyDisplaySettings({ height: 250 }),
)
await waitForAppSettled(page)
await page.screenshot({ path: 'taller.png' })
await browser.close()
```

Each change costs a page evaluate rather than a new browser. `jb.help` on the
page lists the helpers.

## Knowing when JBrowse has finished rendering

JBrowse loads its config, builds a session, resolves an assembly, fetches each
track, and then draws to a canvas — and a screenshot taken at any point before
the last step is a picture of an empty browser that looks like a successful run.

Nearly every signal a browser publishes is **negative** — no loading overlay, no
display in its loading phase, no unpainted canvas — and an absence is equally
true of a page whose JavaScript has not started. Measured against a released
build with two remote tracks:

- `networkidle2` resolves at ~350ms
- the session appears at ~880ms
- the assembly and tracks load at ~2500ms
- the loading overlay only goes up _after that_

A wait chain built from those signals alone finishes in under a second and
reports success.

This package waits on the two **positive** signals instead:

1. **The census.** `AppReadyMarker` publishes what is open as `data-app-views`,
   `data-app-view-types`, `data-app-assemblies` and `data-app-tracks`, and the
   gate reads that one element: at least one view, your assembly among them,
   every trackId and view type you named actually open. A trackId or assembly
   that capture could not check against the config before launching (a saved
   session's, one a spec's connection brings, or any from a config it could not
   fetch) fails here if it never opens. A location that does not resolve and
   leaves your assembly unopened, or a track or view type the app refuses, fails
   within a second or so of the app saying why, with its message. A config,
   session or plugin the app cannot load fails here at once, with the app's own
   message, which it publishes as `data-app-error`.
2. **`[data-app-phase="ready"]`, held.** The session renders it when no view is
   resolving an assembly and no display is fetching. It has to hold for a beat,
   not merely be true once: a display drops to `ready` in the gap between one
   fetch finishing and the debounced next one starting. The hold also waits out
   a view body still loading its code and a display drawing a morph between two
   layouts (`data-display-animating="true"`), neither of which the marker
   reports.

Capture then checks what the frame shows, which the marker does not report. The
marker tracks work, so it reads `ready` over a display whose fetch failed or
that the user canceled. Capture names every display that is unpainted, canceled
or showing an error banner, and fails. It fails too on an error toast or error
box, which belongs to no display: a track whose config fails to load never
becomes a display, so the frame lacks it while every display present has
painted.

**The instance has to be JBrowse v5 or later**, the first release to publish the
marker. Capture reads the instance's `version.txt` before launching a browser
and refuses an older build there, rather than waiting out a timeout on a page
that will never say it has finished.

## Library

```js
import {
  captureJBrowse,
  launchBrowser,
  openJBrowse,
  waitForJBrowseReady,
} from '@jbrowse/capture'

// one call: launch, wait, shoot, close
const { pending, unsettled } = await captureJBrowse({
  genome: 'hg38',
  loc: 'BRCA1',
  tracks: ['hg38-ncbiRefSeqCurated'],
  out: 'brca1.png',
})

// or keep the page, to click things, read state back, or shoot one element
const { browser, page } = await openJBrowse({ genome: 'mm39', loc: 'Sox2' })
const summary = await page.evaluate(() => jb.sessionSummary())
const view = await page.$('[data-testid^="view-container-"]')
await view.screenshot({ path: 'view-only.png' })
await browser.close()

// or a page of your own that embeds a JBrowse component
const own = await launchBrowser()
const ownPage = await own.newPage()
await ownPage.goto('http://localhost:8000/my-widget.html')
await waitForJBrowseReady(ownPage)
await ownPage.screenshot({ path: 'embedded.png' })
await own.close()
```

After a click or a script opens a view, name its type, as in
`waitForJBrowseReady(page, { viewTypes: ['ProteinView'] })`. The app reads ready
from before the launch until the view is added, so a wait on the phase alone can
return on the page as it was. A plugin's view is named the same way, and is
waited on like any other once it publishes `showLoading`.

The CLI covers the common capture and has no flag for the rest. A crop, a click
before the shot or a hidden element is a line of Puppeteer on the page
`openJBrowse` returns, and several views go in a `--spec`. In a script, `tracks`
takes `{ trackId, height: 200 }` entries and `view` takes the view's settings,
as `--track` and `--view` write them.

Two waits, depending on what you did:

- **`waitForJBrowseReady(page)`** is the wait on its own, for a page you
  navigated yourself. `waitForFrame(page)` is its second half alone, for a page
  whose session you already gated, after a resize or a click. `waitForSession`,
  the first half, is exported too.
- **`waitForAppSettled(page)`** is the wait after you click something. A page
  that is loading starts out `loading` and the transition into `ready` is it
  finishing; a page you just clicked is already `ready` and stays that way until
  the click's work registers, so waiting for `ready` there returns on the
  pre-click frame. `waitForAppSettled` requires it to hold, and throws on a
  build with no marker rather than falling back to a wait that cannot fail.

`openJBrowse` opens a JBrowse Web instance. A page of your own that embeds a
JBrowse component, such as an htmlwidget or a notebook widget, publishes the
same marker: `launchBrowser`, navigate, then `waitForJBrowseReady(page)`, as the
last example above does.

## Timeouts and unsettled waits

Puppeteer waits are usually written `.catch(() => {})` so a slow page is not
failed for being slow. The cost is that "everything settled" and "we gave up"
become the same `void` — the run ends with an image and an exit code of 0 either
way, so the exit code no longer shows whether the page finished.

Here every stage reports its outcome, and an unsettled one throws by default,
naming the gate:

```text
gave up waiting after 60000ms: the app never held itself ready (last blocked by
an app still loading); display(s) never painted: pileup-display
(volvox_cram-LinearAlignmentsDisplay) is loading. Raise the timeout, or pass
allowUnsettled (--allowUnsettled) to capture the frame as it stands.
```

`allowUnsettled` (`--allowUnsettled`) takes the frame as it stands instead, and
still tells you what did not settle. It does not cover the session gate: a
trackId or assembly that never opens throws either way, since that frame lacks
the thing you asked to capture.

## Reading the result

The fields on a successful capture, printed by `--json`:

- **`session`** — what `jb.sessionSummary()` answered before the screenshot:
  each view with its visible region and height, and each track with its display,
  height and any phase, error or notice. Undefined on a page that publishes no
  `window.jb`.

- **`unsettled`** — what did not settle: a wait that timed out, a display
  unpainted, canceled or showing an error, or an error on screen. Empty unless
  you passed `allowUnsettled`.
- **`pending`** — displays not showing their data when the screenshot was taken,
  each with its own phase: `loading` is a slow fetch, `error` and `renderError`
  a banner, `canceled` a user's stop, and `ready` a display claiming it finished
  without drawing. Each one is also listed in `unsettled`, so a capture returns
  them only under `allowUnsettled`.
- **`tooLarge`** — displays showing "Requested too much data" instead of their
  features, because the region is wider than the track fetches without being
  asked. The capture still succeeds, since that is the app working as designed,
  and the CLI prints a warning naming them. Narrow the location to draw them.
- **`notices`** — the app's standing warnings, the newest of which the image
  shows over the view, such as a track setting its display does not support, or
  a location that did not resolve in one of several views. A setting the app
  could not read and loaded without is listed. A view's or track's own `notices`
  are listed behind its type or trackId, such as a file whose sequence names or
  lengths do not match the assembly. A session taller than the image is listed
  too, with how many pixels are below it, unless you passed `fullPage`. Each
  WebGL context loss the page logged between the session becoming ready and the
  screenshot is listed too, as `the page logged "…"`, since a display that lost
  its context then may have drawn blank. The capture still succeeds, and the CLI
  prints each one as a warning.

## Callouts

`--annotations` draws arrows, boxes, labels, numbered badges, legends and
lineage trapezoids over the view once it has settled, from a JSON array (inline,
a path, or `-` for stdin). These are the callouts on the JBrowse documentation's
figures, drawn by the same code, so a figure's **Open or rebuild this view**
dialog hands you its callouts as a file to pass here.

```bash
cat > callouts.json <<'JSON'
[
  { "type": "box", "anchor": { "loc": "chr17:43,044,295-43,125,483" } },
  {
    "type": "text",
    "text": "BRCA1",
    "leader": true,
    "anchor": { "trackId": "hg38-ncbiRefSeqCurated", "loc": "chr17:43,044,295", "fracY": 0.5 },
    "dx": -60,
    "dy": -30
  }
]
JSON
npx @jbrowse/capture@next --genome hg38 --loc BRCA1 --track hg38-ncbiRefSeqCurated \
  --annotations callouts.json -o brca1.png
```

Each callout is positioned through an `anchor` that resolves against the running
session, not pixel coordinates from an earlier capture:

- `loc`, with an optional `trackId` and `fracY` (0 is the track's top, 1 its
  bottom), points at a genomic position in a linear genome view. A `view` index
  picks the view, and an array (`[0, 1]`) descends into a synteny view's rows, a
  row collapsed to its ruler included.
- `feature`, with a `trackId`, names a feature or record that track drew by the
  text its label shows (`rs334`, `CYP1A2`). Where the label repeats, a `loc`
  picks the copy.
- `row`, with a `trackId`, names a row of a multi-row track (a sample, a
  haplotype, a species) by its name or the label beside it, a band of rows by
  its label, or a faceted mark track's panel by its label. With a `loc` the
  callout points at that row at that position, or at the variant's column where
  a variant track draws columns, and `fracY` is then a fraction of the row's
  height. A `genotype` beside them (`"1/1"`, or a list of those that would do)
  fails the capture when a variant track draws another genotype there, so a
  callout reading "carries the deletion" cannot outlive its data.
- `score`, with a `trackId` and a `loc`, points at a value a quantitative,
  Manhattan or mark track plots there: the drawn point or bar end nearest it. It
  follows the axis when it rescales, and fails the capture when nothing near
  that value is drawn.
- `lane`, with a `trackId`, names a lane of a multi-way synteny track by its
  lane name (an assembly, or a copy lane's `{grape}chr9`) or the label beside
  it. With a `loc` the callout points at that lane under that position of the
  view.
- `graphNode` names a GFA segment in a graph view or graph track.
- `hLoc` and `vLoc` name a dotplot's cell, as a whole chromosome (`chr4`) or a
  span (`chr4:1-5,000,000`).
- `residue` names a residue of a protein view's 3D structure as chain and number
  (`B:6`); the callout points at its side chain wherever the camera drew it.
- `domain` names a protein domain of an MSA view by its feature name (`NACHT`);
  the callout points at the topmost row on screen that has one.
- `selector` and `text` name an element of the page, such as a menu item.

`dx` and `dy` nudge a callout off its anchor, and `fromAnchor` anchors an
arrow's tail. The full vocabulary is `Annotation` in `annotationOverlay.ts`,
exported as types from this package. An anchor that resolves to nothing, or a
callout that lands outside the image, fails the run rather than writing a
picture with the callout missing or parked in a corner. So do a key the overlay
does not read, an arrow whose ends are closer than its head is long, and
callouts drawn over each other: a label across another label, or an arrow
through a label that is not its own.

In a script, pass the same array as `annotations` to `captureJBrowse`, or call
`drawAnnotations(page, annotations)` on the page `openJBrowse` returns.

## Many screenshots from one browser

`jb2capture batch` takes a JSON array with one object per image and draws them
all from one browser. Each image gets a window of its own, closed after its
screenshot, so no session state passes from one image to the next.

```bash
jb2capture batch captures.json --genome hg38 --track hg38-ncbiRefSeqCurated
```

The manifest comes right after `batch`.

```json
[
  { "loc": "BRCA1", "out": "brca1.png" },
  { "loc": "TP53", "out": "tp53.png", "tracks": ["hg38-clinvarMain"] }
]
```

An object names its `out` and may set `genome`, `config`, `assembly`, `loc`,
`tracks`, `view`, `spec`, `session`, `width`, `height`, `dpr`, `fullPage` and
`annotations`. The command-line flags are the defaults for what an object leaves
out. Its paths, `out` included, resolve against the directory you run in, not
the manifest's. `--concurrency` sets how many windows are open at once (default
4).

Each image is reported on a line of its own with the time it took. A failed
image is reported and the rest continue, a browser that died is relaunched for
the images left, and the exit code is 1 if any image failed. Two objects naming
the same `out` fail before anything is drawn. Chrome flags and `--headed` apply
to the whole batch, so images that need different ones go in separate batches.

In a script, `captureBatch(captures, { concurrency })` takes an array of
`captureJBrowse` options and returns one result per capture, in order.

## CLI

`jb2capture --help` for the full list. Also:

```bash
jb2capture list hg38 conservation   # trackIds matching a filter
jb2capture url --genome hg38 --loc BRCA1   # just print the link, no browser
jb2capture synteny --genome hg38 loc:HOXA1 --genome mm39 loc:Hoxa1 -o hoxa.png
```

A second `--genome`, or `synteny`/`dotplot` as the first word, opens a
comparative view with one row per genome, at its `loc:`. The rows join through
the liftOver comparisons the hosted configs list, as jb2export draws them.

## See also

- [@jbrowse/img](https://www.npmjs.com/package/@jbrowse/img) renders SVG/PNG
  with no browser at all, via server-side React. Prefer it for a static figure;
  use this when you need the real app — canvas and WebGPU rendering, dialogs,
  menus, or state read back out of a running session.
- [Using JBrowse with AI agents](https://jbrowse.org/jb2/docs/agents/)
